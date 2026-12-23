"""Over-run prediction model with DB-enforced uniqueness per user, match, innings, over."""

from django.conf import settings
from django.db import models
from django.db.models import Q


class Prediction(models.Model):
    class Bucket(models.TextChoices):
        LOW = "0-5", "0-5"
        MID = "6-10", "6-10"
        HIGH = "11+", "11+"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="predictions",
    )
    match = models.ForeignKey(
        "matches.Match",
        on_delete=models.CASCADE,
        related_name="predictions",
    )
    innings = models.PositiveSmallIntegerField()
    over_number = models.PositiveSmallIntegerField()
    bucket = models.CharField(max_length=8, choices=Bucket.choices)
    points = models.PositiveSmallIntegerField(default=0)
    is_scored = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-submitted_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "match", "innings", "over_number"],
                name="unique_user_match_inn_over_pred",
            ),
            models.CheckConstraint(
                condition=Q(innings__gte=1),
                name="pred_innings_gte_1",
            ),
            models.CheckConstraint(
                condition=Q(over_number__gte=1),
                name="pred_over_number_gte_1",
            ),
        ]
        indexes = [
            models.Index(fields=["match", "user"], name="idx_pred_match_user"),
            models.Index(
                fields=["match", "innings", "over_number"],
                name="idx_pred_match_inn_over",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"{self.user_id} | {self.match_id} Inn {self.innings} "
            f"Ov {self.over_number}: {self.bucket} ({self.points} pts)"
        )
