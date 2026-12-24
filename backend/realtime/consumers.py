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

Local multi-process dev compatibility:
- When REDIS_URL is configured (production / Upstash Redis), RedisPubSubChannelLayer
  delivers broadcasts directly from `run_simulator` -> Daphne -> WebSocket.
- When REDIS_URL is NOT set (InMemoryChannelLayer across separate `runserver` and
  `run_simulator` processes), a lightweight async DB tailer detects committed rows
  every 0.45s and pushes them straight over this WebSocket with the exact same
  deduplication (`seq <= max_sent_seq`) so scores update live with zero page refresh.
"""

import asyncio
import sys
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.db import DatabaseError
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from chat.models import ChatMessage
from chat.services import serialize_chat_message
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
def _get_latest_chat_id(match_id: str) -> int:
    last = (
        ChatMessage.objects.filter(
            match_id=match_id,
            moderation_status=ChatMessage.ModerationStatus.APPROVED,
        )
        .order_by("-id")
        .values_list("id", flat=True)
        .first()
    )
    return int(last or 0)


@database_sync_to_async
def _get_chat_since(match_id: str, last_chat_id: int) -> list[dict]:
    qs = (
        ChatMessage.objects.filter(
            match_id=match_id,
            id__gt=last_chat_id,
            moderation_status=ChatMessage.ModerationStatus.APPROVED,
        )
        .select_related("user")
        .order_by("id")
    )
    return [serialize_chat_message(msg) for msg in qs]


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
        self.max_chat_id: int = 0
        self.user = AnonymousUser()
        self._watcher_task: asyncio.Task | None = None
        self._sent_chat_ids: set[int] = set()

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
        self._sent_chat_ids = set()

        # CRITICAL: Join group BEFORE querying PostgreSQL so live balls aren't missed.
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        try:
            replayed_count = await self._replay_missed_and_drain(since)
            self.max_chat_id = await _get_latest_chat_id(self.match_id)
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
            return

        # Only run cross-process DB watcher when Redis broker is NOT configured
        # (and skip during Django's test runner to keep in-memory DB teardown clean).
        is_test_runner = len(sys.argv) > 1 and sys.argv[1] == "test"
        if not settings.REDIS_URL and not is_test_runner:
            self._watcher_task = asyncio.create_task(self._watch_db_for_updates())

    async def _watch_db_for_updates(self):
        """Relay balls/chats written by an external `run_simulator` process when Redis is off."""
        try:
            while True:
                await asyncio.sleep(0.45)
                if not self.match_id or self.replaying:
                    continue
                try:
                    new_balls = await _get_balls_since(self.match_id, self.max_sent_seq)
                    for payload in new_balls:
                        seq = int(payload.get("seq", 0))
                        if seq > self.max_sent_seq:
                            self.max_sent_seq = seq
                            await self.send_json(payload)

                    new_chats = await _get_chat_since(self.match_id, self.max_chat_id)
                    for msg in new_chats:
                        msg_id = int(msg.get("id", 0))
                        if msg_id > self.max_chat_id:
                            self.max_chat_id = msg_id
                        if msg_id not in self._sent_chat_ids:
                            self._sent_chat_ids.add(msg_id)
                            await self.send_json(msg)
                except DatabaseError:
                    await asyncio.sleep(0.5)
        except asyncio.CancelledError:
            return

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
        if self._watcher_task is not None:
            self._watcher_task.cancel()
            try:
                await self._watcher_task
            except asyncio.CancelledError:
                pass
            self._watcher_task = None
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
        if not payload:
            return
        if payload.get("type") == "chat" and "id" in payload:
            msg_id = int(payload["id"])
            if msg_id in self._sent_chat_ids:
                return
            self._sent_chat_ids.add(msg_id)
            if msg_id > self.max_chat_id:
                self.max_chat_id = msg_id
        await self.send_json(payload)
