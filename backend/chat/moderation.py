"""
Independent chat moderation service.

Uses a deterministic local safety filter immediately (zero latency, works offline)
plus an optional external AI moderation hook (connected to Gemini in Stage 12).
Completely decoupled from the ball delivery pipeline so chat issues never stall live scores.
"""

from dataclasses import dataclass
import re

# Curated profanity / harassment / threat / spam patterns (word-boundary safe).
_BLOCKED_PATTERNS = [
    re.compile(r"\b(idiot|moron|stupid\s+fool|shut\s+up\s+loser|bastard|asshole|bitch|fuck(?:ing|er|ed)?|shit(?:ty)?|dickhead|cunt)\b", re.IGNORECASE),
    re.compile(r"\b(kill\s+yourself|kys|i\s+will\s+kill\s+you|die\s+you|go\s+die|beat\s+you\s+up)\b", re.IGNORECASE),
    re.compile(r"\b(scam\s+link|free\s+crypto|buy\s+followers|click\s+here\s+to\s+win)\b", re.IGNORECASE),
]


@dataclass(frozen=True)
class ModerationResult:
    allowed: bool
    reason: str = ""
    source: str = "rules"


def _local_safety_check(text: str) -> ModerationResult:
    cleaned = text.strip()
    if not cleaned:
        return ModerationResult(allowed=False, reason="Message cannot be empty.", source="rules")

    for pattern in _BLOCKED_PATTERNS:
        if pattern.search(cleaned):
            return ModerationResult(
                allowed=False,
                reason="Message violated community guidelines (abusive or inappropriate content).",
                source="rules",
            )

    return ModerationResult(allowed=True, source="rules")


def moderate_chat_message(text: str, *, ai_moderator=None) -> ModerationResult:
    """
    Run fast deterministic local safety rules first, then optional AI moderation callback.
    Safe fallback: if AI moderator times out or errors, rely on local safety result rather
    than crashing chat with HTTP 500.
    """
    local_result = _local_safety_check(text)
    if not local_result.allowed:
        return local_result

    if ai_moderator is not None:
        try:
            ai_result = ai_moderator(text)
            if isinstance(ai_result, ModerationResult):
                return ai_result
        except Exception:
            # Fail safely to local check when external AI provider is down/timed out.
            return local_result

    return local_result
