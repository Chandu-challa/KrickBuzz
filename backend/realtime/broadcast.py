"""
Broadcast hook called ONLY inside transaction.on_commit(...) after PostgreSQL persists a ball.

Stage 9 mounts the Django Channels WebSocket consumer reading group `match_<match_id>`.
Keeping this lightweight helper prevents broadcasting unpersisted deliveries.
"""

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def match_group_name(match_id: str) -> str:
    return f"match_{match_id}"


def serialize_ball_event(ball) -> dict:
    """Canonical delivery event payload shared by REST replay and WebSocket broadcast."""
    from matches.scoring import format_ball_bubble

    innings = ball.innings
    return {
        "type": "ball",
        "seq": ball.seq,
        "match_id": ball.match_id,
        "innings": innings.innings_number,
        "over_number": ball.over_number,
        "ball_in_over": ball.ball_in_over,
        "batter_name": ball.batter_name,
        "bowler_name": ball.bowler_name,
        "batter_runs": ball.batter_runs,
        "extras_runs": ball.extras_runs,
        "total_runs": ball.total_runs,
        "extra_type": ball.extra_type,
        "is_legal": ball.is_legal,
        "is_wicket": ball.is_wicket,
        "wicket_type": ball.wicket_type,
        "delivery_type": ball.delivery_type,
        "label": format_ball_bubble(ball),
        "commentary": ball.commentary_text or ball.fallback_commentary,
        "commentary_status": ball.commentary_status,
        "score": {
            "total_runs": innings.total_runs,
            "wickets": innings.wickets,
            "legal_balls": innings.legal_balls,
            "overs": innings.overs_display,
            "crr": innings.current_run_rate,
        },
        "created_at": ball.created_at.isoformat(),
    }


def broadcast_payload(match_id: str, payload: dict) -> None:
    """Best-effort broadcast of an already-snapshotted ball event payload."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            match_group_name(match_id),
            {"type": "ball.event", "payload": payload},
        )
    except Exception as exc:  # pragma: no cover - defensive guard when broker offline
        logger.warning(
            "Failed to broadcast ball seq=%s for match=%s: %s",
            payload.get("seq"),
            match_id,
            exc,
        )


def broadcast_ball_event(ball) -> None:
    """Best-effort broadcast to the Channels layer; never crashes DB persistence."""
    broadcast_payload(ball.match_id, serialize_ball_event(ball))


def broadcast_match_event(match_id: str, payload: dict) -> None:
    """Broadcast non-ball events (leaderboard, chat, commentary) via match.event."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            match_group_name(match_id),
            {"type": "match.event", "payload": payload},
        )
    except Exception as exc:  # pragma: no cover - defensive guard when broker offline
        logger.warning(
            "Failed to broadcast match_event type=%s for match=%s: %s",
            payload.get("type"),
            match_id,
            exc,
        )
