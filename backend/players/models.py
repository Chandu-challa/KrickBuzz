"""Player directory models (populated via external sync in Stage 6 or seeded)."""

from django.db import models


class Player(models.Model):
    external_id = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
        help_text="Provider player identifier to prevent duplicate sync records.",
    )
    name = models.CharField(max_length=120)
    image_url = models.URLField(max_length=500, blank=True)
    country = models.CharField(max_length=80, blank=True)
    role = models.CharField(max_length=60, blank=True)
    batting_style = models.CharField(max_length=60, blank=True)
    bowling_style = models.CharField(max_length=60, blank=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["name"], name="idx_player_name"),
            models.Index(fields=["role"], name="idx_player_role"),
            models.Index(fields=["country"], name="idx_player_country"),
        ]

    def __str__(self) -> str:
        return self.name
