"""Match-scoped fan chat model with moderation status and rate-limit indexes."""

from django.conf import settings
from django.db import models


class ChatMessage(models.Model):
    class ModerationStatus(models.TextChoices):
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    match = models.ForeignKey(
        "matches.Match",
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    text = models.TextField(max_length=500)
    moderation_status = models.CharField(
        max_length=10,
        choices=ModerationStatus.choices,
        default=ModerationStatus.APPROVED,
    )
    moderation_reason = models.CharField(max_length=180, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["match", "created_at"], name="idx_chat_match_created"),
            models.Index(fields=["user", "created_at"], name="idx_chat_user_created"),
        ]

    def __str__(self) -> str:
        return f"{self.match_id} | {self.user_id} [{self.moderation_status}]"
