"""Match, Innings, and Ball models — PostgreSQL is the single source of truth."""

from django.db import models
from django.db.models import F, Q


class Match(models.Model):
    class Status(models.TextChoices):
        UPCOMING = "UPCOMING", "Upcoming"
        LIVE = "LIVE", "Live"
        PAUSED = "PAUSED", "Paused"
        COMPLETED = "COMPLETED", "Completed"

    class MatchType(models.TextChoices):
        T20 = "T20", "T20"
        ODI = "ODI", "ODI"
        TEST = "TEST", "Test"
        DEMO = "DEMO", "Demo"

    # String primary key so the mandatory assessment demo match has id="demo".
    id = models.CharField(max_length=64, primary_key=True)
    team_a = models.ForeignKey(
        "teams.Team",
        on_delete=models.PROTECT,
        related_name="matches_as_team_a",
    )
    team_b = models.ForeignKey(
        "teams.Team",
        on_delete=models.PROTECT,
        related_name="matches_as_team_b",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.UPCOMING,
        db_index=True,
    )
    match_type = models.CharField(
        max_length=10,
        choices=MatchType.choices,
        default=MatchType.T20,
    )
    overs_limit = models.PositiveSmallIntegerField(default=20)
    venue = models.CharField(max_length=180, blank=True)
    start_time = models.DateTimeField(null=True, blank=True)
    current_innings_number = models.PositiveSmallIntegerField(default=1)
    simulator_running = models.BooleanField(default=False)
    simulator_updated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "matches"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(team_a=F("team_b")),
                name="match_distinct_teams",
            ),
            models.CheckConstraint(
                condition=Q(overs_limit__gte=1),
                name="match_overs_limit_gte_1",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.id}: {self.team_a.name} vs {self.team_b.name}"


class Innings(models.Model):
    match = models.ForeignKey(
        Match,
        on_delete=models.CASCADE,
        related_name="innings",
    )
    innings_number = models.PositiveSmallIntegerField()
    batting_team = models.ForeignKey(
        "teams.Team",
        on_delete=models.PROTECT,
        related_name="batting_innings",
    )
    bowling_team = models.ForeignKey(
        "teams.Team",
        on_delete=models.PROTECT,
        related_name="bowling_innings",
    )
    total_runs = models.PositiveIntegerField(default=0)
    wickets = models.PositiveSmallIntegerField(default=0)
    # Legal balls stored as an integer — never float overs as source of truth!
    legal_balls = models.PositiveIntegerField(default=0)
    is_completed = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "innings"
        ordering = ["match", "innings_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["match", "innings_number"],
                name="unique_match_innings",
            ),
            models.CheckConstraint(
                condition=Q(wickets__lte=10),
                name="innings_max_10_wickets",
            ),
            models.CheckConstraint(
                condition=~Q(batting_team=F("bowling_team")),
                name="innings_distinct_teams",
            ),
            models.CheckConstraint(
                condition=Q(innings_number__gte=1),
                name="innings_number_gte_1",
            ),
        ]

    @property
    def overs_display(self) -> str:
        """Convert integer legal balls to standard cricket overs notation (e.g. 4.3)."""
        completed_overs, balls_in_current = divmod(self.legal_balls, 6)
        return f"{completed_overs}.{balls_in_current}"

    @property
    def current_run_rate(self) -> float:
        """Compute run rate using exact legal balls (returns 0.0 before first legal ball)."""
        if self.legal_balls == 0:
            return 0.0
        return round((self.total_runs * 6) / self.legal_balls, 2)

    def __str__(self) -> str:
        return (
            f"{self.match_id} Inn {self.innings_number}: "
            f"{self.total_runs}/{self.wickets} ({self.overs_display})"
        )


class Ball(models.Model):
    class ExtraType(models.TextChoices):
        NONE = "NONE", "None"
        WIDE = "WIDE", "Wide"
        NO_BALL = "NO_BALL", "No Ball"
        BYE = "BYE", "Bye"
        LEG_BYE = "LEG_BYE", "Leg Bye"

    class DeliveryType(models.TextChoices):
        DOT = "DOT", "Dot"
        SINGLE = "SINGLE", "Single"
        DOUBLE = "DOUBLE", "Double"
        TRIPLE = "TRIPLE", "Triple"
        FOUR = "FOUR", "Four"
        SIX = "SIX", "Six"
        WICKET = "WICKET", "Wicket"
        WIDE = "WIDE", "Wide"
        NO_BALL = "NO_BALL", "No Ball"
        BYE = "BYE", "Bye"
        LEG_BYE = "LEG_BYE", "Leg Bye"

    class CommentaryStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        AI = "AI", "AI"
        FALLBACK = "FALLBACK", "Fallback"

    match = models.ForeignKey(
        Match,
        on_delete=models.CASCADE,
        related_name="balls",
    )
    innings = models.ForeignKey(
        Innings,
        on_delete=models.CASCADE,
        related_name="balls",
    )
    seq = models.PositiveIntegerField()
    over_number = models.PositiveSmallIntegerField(
        help_text="1-indexed over number (e.g., 1 for balls 0.1–0.6).",
    )
    ball_in_over = models.PositiveSmallIntegerField()
    batter = models.ForeignKey(
        "players.Player",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="balls_batted",
    )
    bowler = models.ForeignKey(
        "players.Player",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="balls_bowled",
    )
    # Denormalized snapshot labels preserve historical text even if a player FK changes.
    batter_name = models.CharField(max_length=120, blank=True)
    bowler_name = models.CharField(max_length=120, blank=True)
    batter_runs = models.PositiveSmallIntegerField(default=0)
    extras_runs = models.PositiveSmallIntegerField(default=0)
    total_runs = models.PositiveSmallIntegerField(default=0)
    extra_type = models.CharField(
        max_length=12,
        choices=ExtraType.choices,
        default=ExtraType.NONE,
    )
    is_legal = models.BooleanField(default=True)
    is_wicket = models.BooleanField(default=False)
    wicket_type = models.CharField(max_length=40, blank=True)
    delivery_type = models.CharField(
        max_length=12,
        choices=DeliveryType.choices,
        default=DeliveryType.DOT,
    )
    fallback_commentary = models.TextField(blank=True)
    commentary_text = models.TextField(blank=True)
    commentary_status = models.CharField(
        max_length=10,
        choices=CommentaryStatus.choices,
        default=CommentaryStatus.FALLBACK,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["match", "seq"]
        constraints = [
            models.UniqueConstraint(
                fields=["match", "seq"],
                name="unique_match_ball_seq",
            ),
            models.CheckConstraint(
                condition=Q(total_runs=F("batter_runs") + F("extras_runs")),
                name="ball_total_runs_sum",
            ),
            models.CheckConstraint(
                condition=Q(seq__gte=1),
                name="ball_seq_gte_1",
            ),
            models.CheckConstraint(
                condition=Q(over_number__gte=1),
                name="ball_over_number_gte_1",
            ),
        ]
        indexes = [
            models.Index(fields=["match", "seq"], name="idx_ball_match_seq"),
            models.Index(
                fields=["match", "innings", "over_number"],
                name="idx_ball_match_inn_over",
            ),
        ]

    def __str__(self) -> str:
        return (
            f"{self.match_id} #{self.seq} "
            f"(Inn {self.innings.innings_number} Ov {self.over_number}.{self.ball_in_over}: "
            f"{self.delivery_type})"
        )
