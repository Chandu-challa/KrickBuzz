"""Chat persistence, 5-msg/10s rate limit enforcement, moderation, and WS broadcast."""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from chat.models import ChatMessage
from chat.moderation import moderate_chat_message
from matches.models import Match
from realtime.broadcast import broadcast_match_event

RATE_LIMIT_MAX_MESSAGES = 5
RATE_LIMIT_WINDOW_SECONDS = 10


class ChatRateLimitError(Exception):
    """Raised when a user exceeds 5 messages in 10 seconds."""


class ChatModerationError(Exception):
    """Raised when a message is rejected by moderation (HTTP 422)."""


def serialize_chat_message(msg: ChatMessage) -> dict:
    return {
        "type": "chat",
        "id": msg.id,
        "match_id": msg.match_id,
        "user_id": msg.user_id,
        "user_name": msg.user.name,
        "user_role": msg.user.role,
        "text": msg.text,
        "created_at": msg.created_at.isoformat(),
    }


def post_chat_message(*, user, match: Match, text: str, ai_moderator=None) -> ChatMessage:
    """
    Enforce backend rate limit -> run moderation -> persist -> broadcast ONLY approved messages.
    Rejected messages are stored with REJECTED status for audit and NEVER broadcast.
    """
    window_start = timezone.now() - timedelta(seconds=RATE_LIMIT_WINDOW_SECONDS)
    recent_count = ChatMessage.objects.filter(
        user=user,
        created_at__gte=window_start,
        moderation_status=ChatMessage.ModerationStatus.APPROVED,
    ).count()

    if recent_count >= RATE_LIMIT_MAX_MESSAGES:
        raise ChatRateLimitError(
            f"Rate limit exceeded: maximum {RATE_LIMIT_MAX_MESSAGES} messages per {RATE_LIMIT_WINDOW_SECONDS} seconds."
        )

    decision = moderate_chat_message(text, ai_moderator=ai_moderator)
    if not decision.allowed:
        ChatMessage.objects.create(
            user=user,
            match=match,
            text=text,
            moderation_status=ChatMessage.ModerationStatus.REJECTED,
            moderation_reason=decision.reason[:180],
        )
        raise ChatModerationError(decision.reason or "Message rejected by moderation.")

    with transaction.atomic():
        msg = ChatMessage.objects.create(
            user=user,
            match=match,
            text=text,
            moderation_status=ChatMessage.ModerationStatus.APPROVED,
        )
        msg.user = user
        payload = serialize_chat_message(msg)
        match_id_snapshot = match.id
        transaction.on_commit(lambda: broadcast_match_event(match_id_snapshot, payload))

    return msg
