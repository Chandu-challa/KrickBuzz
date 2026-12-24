"""Business logic for over predictions, backend locking, scoring, and leaderboard."""

from django.db import IntegrityError, transaction
from django.db.models import Count, Min, Q, Sum

from matches.models import Ball, Innings, Match
from predictions.models import Prediction

BUCKET_ORDER = [
    Prediction.Bucket.LOW,   # index 0: 0-5
    Prediction.Bucket.MID,   # index 1: 6-10
    Prediction.Bucket.HIGH,  # index 2: 11+
]


class PredictionLockedError(Exception):
    """Raised when a fan submits a prediction for an over that has already started."""


class DuplicatePredictionError(Exception):
    """Raised when a fan already predicted the same (match, innings, over)."""


def runs_to_bucket(runs: int) -> str:
    """Map actual total runs scored in an over (including extras) to a bucket."""
    if runs <= 5:
        return Prediction.Bucket.LOW
    if runs <= 10:
        return Prediction.Bucket.MID
    return Prediction.Bucket.HIGH


def calculate_points(predicted_bucket: str, actual_bucket: str) -> int:
    """
    Assessment scoring matrix:
    - Exact bucket match: 10 points
    - Adjacent bucket:     3 points
    - Opposite bucket:     0 points
    """
    pred_idx = BUCKET_ORDER.index(predicted_bucket)
    actual_idx = BUCKET_ORDER.index(actual_bucket)
    distance = abs(pred_idx - actual_idx)
    if distance == 0:
        return 10
    if distance == 1:
        return 3
    return 0


def get_next_open_over(match: Match) -> tuple[int, int]:
    """Return (innings_number, next_open_over_number) accepting predictions."""
    inn = (
        Innings.objects.filter(match=match, innings_number=match.current_innings_number)
        .only("innings_number", "legal_balls", "is_completed")
        .first()
    )
    if not inn:
        return (match.current_innings_number, 1)
    if inn.is_completed:
        return (inn.innings_number + 1, 1)
    # Current ongoing over is (legal_balls // 6) + 1.
    # If zero balls have been bowled in the current over, that over is still open!
    current_over = (inn.legal_balls // 6) + 1
    started = Ball.objects.filter(
        match=match,
        innings=inn,
        over_number=current_over,
    ).exists()
    return (inn.innings_number, current_over + 1 if started else current_over)


@transaction.atomic
def submit_prediction(
    *,
    user,
    match_id: str,
    innings_number: int,
    over_number: int,
    bucket: str,
) -> Prediction:
    """
    Lock match row, verify the target over has NOT started yet, and enforce uniqueness.
    """
    match = Match.objects.select_for_update().get(id=match_id)

    if innings_number < match.current_innings_number:
        raise PredictionLockedError(f"Innings {innings_number} is already closed.")

    target_inn = Innings.objects.filter(match=match, innings_number=innings_number).first()
    if target_inn is not None:
        if target_inn.is_completed:
            raise PredictionLockedError(f"Innings {innings_number} is already completed.")
        # Lock strictly once ANY delivery (even a wide/no-ball) exists for that over.
        over_started = Ball.objects.filter(
            match=match,
            innings=target_inn,
            over_number=over_number,
        ).exists()
        if over_started:
            raise PredictionLockedError(
                f"Over {over_number} of innings {innings_number} has already started — predictions are locked."
            )

    if over_number > match.overs_limit:
        raise PredictionLockedError(
            f"Over {over_number} exceeds the match limit ({match.overs_limit} overs)."
        )

    if Prediction.objects.filter(
        user=user,
        match=match,
        innings=innings_number,
        over_number=over_number,
    ).exists():
        raise DuplicatePredictionError(
            f"You already submitted a prediction for innings {innings_number}, over {over_number}."
        )

    try:
        return Prediction.objects.create(
            user=user,
            match=match,
            innings=innings_number,
            over_number=over_number,
            bucket=bucket,
        )
    except IntegrityError as exc:
        raise DuplicatePredictionError(
            f"You already submitted a prediction for innings {innings_number}, over {over_number}."
        ) from exc


def score_completed_over(*, match: Match, innings: Innings, over_number: int) -> dict:
    """
    Score all unscored predictions for a completed over inside the caller's atomic tx.
    Total runs include ALL deliveries in that over (legal + wides + no-balls + byes + leg-byes).
    """
    over_total = (
        Ball.objects.filter(match=match, innings=innings, over_number=over_number)
        .aggregate(total=Sum("total_runs"))["total"]
        or 0
    )
    actual_bucket = runs_to_bucket(over_total)

    pending = list(
        Prediction.objects.filter(
            match=match,
            innings=innings.innings_number,
            over_number=over_number,
            is_scored=False,
        )
    )

    to_update: list[Prediction] = []
    for pred in pending:
        pred.points = calculate_points(pred.bucket, actual_bucket)
        pred.is_scored = True
        to_update.append(pred)

    if to_update:
        Prediction.objects.bulk_update(to_update, ["points", "is_scored"])

    return {
        "innings": innings.innings_number,
        "over_number": over_number,
        "over_runs": over_total,
        "actual_bucket": actual_bucket,
        "scored_count": len(to_update),
    }


def get_leaderboard(match_id: str) -> list[dict]:
    """Aggregate match leaderboard ordered by total_points DESC, exact hits DESC, earliest submit."""
    rows = (
        Prediction.objects.filter(match_id=match_id)
        .values("user_id", "user__name")
        .annotate(
            # Name alias `total_points` (NOT `points`) so it doesn't shadow model field `points` in Q(points=10).
            total_points=Sum("points"),
            predictions_count=Count("id"),
            scored_count=Count("id", filter=Q(is_scored=True)),
            exact_hits=Count("id", filter=Q(is_scored=True, points=10)),
            first_submit=Min("submitted_at"),
        )
        .order_by("-total_points", "-exact_hits", "first_submit", "user__name")
    )

    leaderboard: list[dict] = []
    for idx, row in enumerate(rows, start=1):
        leaderboard.append(
            {
                "rank": idx,
                "user_id": row["user_id"],
                "name": row["user__name"],
                "points": row["total_points"] or 0,
                "predictions_count": row["predictions_count"],
                "scored_count": row["scored_count"],
                "exact_hits": row["exact_hits"],
            }
        )
    return leaderboard
