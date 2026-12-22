"""Cricket team directory and historical squad membership models."""

from django.db import models


class Team(models.Model):
    external_id = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
        help_text="Provider team identifier to prevent duplicate sync records.",
    )
    name = models.CharField(max_length=120)
    short_name = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=80, blank=True)
    logo_url = models.CharField(max_length=500, blank=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["name"], name="idx_team_name"),
            models.Index(fields=["country"], name="idx_team_country"),
        ]

    def __str__(self) -> str:
        return self.name


class TeamPlayer(models.Model):
    """Links players to teams per season so squad histories are preserved."""

    team = models.ForeignKey(
        Team,
        on_delete=models.CASCADE,
        related_name="squad_entries",
    )
    player = models.ForeignKey(
        "players.Player",
        on_delete=models.CASCADE,
        related_name="team_entries",
    )
    squad_label = models.CharField(max_length=80, blank=True)
    season = models.CharField(max_length=32, default="default")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["team", "player", "season"],
                name="unique_team_player_season",
            )
        ]
        indexes = [
            models.Index(fields=["team", "season"], name="idx_team_player_season"),
        ]

    def __str__(self) -> str:
        return f"{self.player.name} -> {self.team.name} ({self.season})"
