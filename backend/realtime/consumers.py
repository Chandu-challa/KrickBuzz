"""
Real-time Django Channels WebSocket consumer for KRIKBUZZ LIVE.

Endpoint: /ws?matchId=demo&since={seq}

Zero-gap replay algorithm:
1. Validate matchId & since (and optional JWT token if supplied).
2. Join the Channels group FIRST while setting self.replaying = True.
3. Accept the socket and query PostgreSQL for all balls with seq > since (ASC).
   Any live ball published while the DB query is running enters self.live_buffer.
4. Send the DB replay batch, tracking self.max_sent_seq.
5. Drain self.live_buffer in ascending seq order, skipping any seq <= max_sent_seq.
6. Switch to live streaming while continuing to suppress duplicates.
"""

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from matches.models import Ball, Match
from realtime.broadcast import match_group_name, serialize_ball_event


@database_sync_to_async
def _match_exists(match_id: str) -> bool:
    return Match.objects.filter(id=match_id).exists()


@database_sync_to_async
def _get_balls_since(match_id: str, since: int) -> list[dict]:
    qs = (
        Ball.objects.filter(match_id=match_id, seq__gt=since)
        .select_related("innings")
        .order_by("seq")
    )
    return [serialize_ball_event(ball) for ball in qs]


@database_sync_to_async
def _get_user_from_token(raw_token: str):
    token = AccessToken(raw_token)
    user_id = token.get("user_id")
    return User.objects.filter(id=user_id, is_active=True).first()


class MatchStreamConsumer(AsyncJsonWebsocketConsumer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.match_id: str | None = None
        self.group_name: str | None = None
        self.replaying: bool = False
        self.live_buffer: list[dict] = []
        self.max_sent_seq: int = 0
        self.user = AnonymousUser()

    async def connect(self):
        params = parse_qs(self.scope.get("query_string", b"").decode("utf-8"))
        match_id = (params.get("matchId") or [""])[0].strip()
        raw_since = (params.get("since") or ["0"])[0].strip()
        raw_token = (params.get("token") or [""])[0].strip()

        if not match_id:
            await self.close(code=4400)
            return

        try:
            since = int(raw_since)
        except ValueError:
            await self.close(code=4400)
            return
        if since < 0:
            await self.close(code=4400)
            return

        # Optional JWT authentication: valid token binds user; invalid token is rejected.
        if raw_token:
            try:
                user = await _get_user_from_token(raw_token)
            except (TokenError, Exception):
                await self.close(code=4401)
                return
            if user is None:
                await self.close(code=4401)
                return
            self.user = user

        if not await _match_exists(match_id):
            await self.close(code=4404)
            return

        self.match_id = match_id
        self.group_name = match_group_name(match_id)
        self.replaying = True
        self.live_buffer = []
        self.max_sent_seq = since

        # CRITICAL: Join group BEFORE querying PostgreSQL so live balls aren't missed.
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        try:
            replayed_count = await self._replay_missed_and_drain(since)
            await self.send_json(
                {
                    "type": "ready",
                    "match_id": self.match_id,
                    "replayed": replayed_count,
                    "last_seq": self.max_sent_seq,
                }
            )
        except Exception:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
            await self.close(code=1011)

    async def _replay_missed_and_drain(self, since: int) -> int:
        sent_count = 0
        db_balls = await _get_balls_since(self.match_id, since)

        for payload in db_balls:
            seq = int(payload.get("seq", 0))
            if seq > self.max_sent_seq:
                self.max_sent_seq = seq
                await self.send_json(payload)
                sent_count += 1

        # Drain any live ball events that arrived while the DB query ran.
        while self.live_buffer:
            pending = sorted(self.live_buffer, key=lambda item: int(item.get("seq", 0)))
            self.live_buffer = []
            for payload in pending:
                seq = int(payload.get("seq", 0))
                if seq > self.max_sent_seq:
                    self.max_sent_seq = seq
                    await self.send_json(payload)
                    sent_count += 1

        self.replaying = False
        return sent_count

    async def disconnect(self, close_code):
        if self.group_name:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def ball_event(self, event: dict):
        payload = event.get("payload") or {}
        seq = int(payload.get("seq", 0))

        if self.replaying:
            self.live_buffer.append(payload)
            return

        if seq <= self.max_sent_seq:
            return

        self.max_sent_seq = seq
        await self.send_json(payload)

    async def match_event(self, event: dict):
        """Pass-through hook for Stage 10–12 non-ball events (leaderboard, chat, commentary)."""
        payload = event.get("payload")
        if payload:
            await self.send_json(payload)
