"""Over-run and milestone (6/10/15/20 ov) prediction models with DB-enforced uniqueness."""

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
    actual_runs = models.PositiveSmallIntegerField(null=True, blank=True)
    actual_bucket = models.CharField(max_length=8, blank=True, default="")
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


class MilestonePrediction(models.Model):
    """Cumulative team score prediction at key T20 milestones: 6, 10, 15, or 20 overs."""

    class Milestone(models.IntegerChoices):
        OV_6 = 6, "6 Overs (Powerplay)"
        OV_10 = 10, "10 Overs"
        OV_15 = 15, "15 Overs"
        OV_20 = 20, "20 Overs (Innings)"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="milestone_predictions",
    )
    match = models.ForeignKey(
        "matches.Match",
        on_delete=models.CASCADE,
        related_name="milestone_predictions",
    )
    innings = models.PositiveSmallIntegerField()
    milestone_overs = models.PositiveSmallIntegerField(choices=Milestone.choices)
    bucket = models.CharField(max_length=16)
    actual_runs = models.PositiveSmallIntegerField(null=True, blank=True)
    actual_bucket = models.CharField(max_length=16, blank=True, default="")
    points = models.PositiveSmallIntegerField(default=0)
    is_scored = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-submitted_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "match", "innings", "milestone_overs"],
                name="unique_user_match_inn_milestone_pred",
            ),
            models.CheckConstraint(
                condition=Q(innings__gte=1),
                name="mpred_innings_gte_1",
            ),
            models.CheckConstraint(
                condition=Q(milestone_overs__in=[6, 10, 15, 20]),
                name="mpred_milestone_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["match", "user"], name="idx_mpred_match_user"),
            models.Index(
                fields=["match", "innings", "milestone_overs"],
                name="idx_mpred_match_inn_ms",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"{self.user_id} | {self.match_id} Inn {self.innings} "
            f"{self.milestone_overs} ov: {self.bucket} ({self.points} pts)"
        )
