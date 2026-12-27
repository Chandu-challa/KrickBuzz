"""Business logic for over & milestone (6/10/15/20 ov) predictions, locking, scoring, and history."""

from collections import defaultdict

from django.db import IntegrityError, transaction
from django.db.models import Count, Min, Q, Sum

from matches.models import Ball, Innings, Match
from predictions.models import MilestonePrediction, Prediction

BUCKET_ORDER = [
    Prediction.Bucket.LOW,   # index 0: 0-5
    Prediction.Bucket.MID,   # index 1: 6-10
    Prediction.Bucket.HIGH,  # index 2: 11+
]

MILESTONE_OVERS: tuple[int, ...] = (6, 10, 15, 20)

# T20 cumulative score buckets for milestone predictions.
MILESTONE_BUCKETS: dict[int, tuple[tuple[str, int | None, int | None], ...]] = {
    6: (("0-40", 0, 40), ("41-55", 41, 55), ("56+", 56, None)),
    10: (("0-75", 0, 75), ("76-95", 76, 95), ("96+", 96, None)),
    15: (("0-120", 0, 120), ("121-145", 121, 145), ("146+", 146, None)),
    20: (("0-160", 0, 160), ("161-190", 161, 190), ("191+", 191, None)),
}

MILESTONE_LABELS: dict[int, str] = {
    6: "6 Overs (Powerplay)",
    10: "10 Overs (Mid-Innings)",
    15: "15 Overs (Death Setup)",
    20: "20 Overs (Full Innings)",
}


class PredictionLockedError(Exception):
    """Raised when a fan submits a prediction for a past, started, or invalid over/milestone."""


class DuplicatePredictionError(Exception):
    """Raised when a fan already predicted the same (match, innings, over/milestone)."""


class InvalidMilestoneBucketError(Exception):
    """Raised when a milestone bucket doesn't match the valid options for that milestone."""


def runs_to_bucket(runs: int) -> str:
    """Map actual total runs scored in an over (including extras) to a bucket."""
    if runs <= 5:
        return Prediction.Bucket.LOW
    if runs <= 10:
        return Prediction.Bucket.MID
    return Prediction.Bucket.HIGH


def calculate_points(predicted_bucket: str, actual_bucket: str) -> int:
    """
    Assessment scoring matrix for every-over predictions:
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


def milestone_bucket_options(milestone_overs: int) -> list[str]:
    return [b[0] for b in MILESTONE_BUCKETS.get(milestone_overs, ())]


def milestone_runs_to_bucket(milestone_overs: int, runs: int) -> str:
    for label, lo, hi in MILESTONE_BUCKETS[milestone_overs]:
        if lo is not None and runs < lo:
            continue
        if hi is not None and runs > hi:
            continue
        return label
    return MILESTONE_BUCKETS[milestone_overs][-1][0]


def calculate_milestone_points(
    milestone_overs: int,
    predicted_bucket: str,
    actual_bucket: str,
) -> int:
    """Milestone scoring matrix: Exact = 20 pts, Adjacent = 8 pts, Opposite = 0 pts."""
    order = milestone_bucket_options(milestone_overs)
    pred_idx = order.index(predicted_bucket)
    actual_idx = order.index(actual_bucket)
    distance = abs(pred_idx - actual_idx)
    if distance == 0:
        return 20
    if distance == 1:
        return 8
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
    current_over = (inn.legal_balls // 6) + 1
    started = Ball.objects.filter(
        match=match,
        innings=inn,
        over_number=current_over,
    ).exists()
    return (inn.innings_number, current_over + 1 if started else current_over)


def get_open_overs(match: Match) -> tuple[int, list[int]]:
    """Return (active_innings_number, list of all upcoming open over numbers)."""
    inn_num, first_open = get_next_open_over(match)
    if match.status == Match.Status.COMPLETED:
        return (inn_num, [])
    if first_open > match.overs_limit:
        return (inn_num, [])
    return (inn_num, list(range(first_open, match.overs_limit + 1)))


def _is_milestone_locked(match: Match, inn: Innings | None, milestone_overs: int) -> tuple[bool, str]:
    if match.status == Match.Status.COMPLETED:
        return (True, "Match is completed.")
    if milestone_overs > match.overs_limit:
        return (True, f"Exceeds match limit ({match.overs_limit} overs).")
    if inn is None:
        return (False, "")
    if inn.is_completed:
        return (True, f"Innings {inn.innings_number} is already completed.")
    if inn.legal_balls >= milestone_overs * 6:
        return (True, f"Over {milestone_overs} has already been completed.")
    over_started = Ball.objects.filter(
        match=match,
        innings=inn,
        over_number=milestone_overs,
    ).exists()
    if over_started:
        return (
            True,
            f"Over {milestone_overs} has already started — milestone prediction locked.",
        )
    return (False, "")


def get_milestones_status(match: Match, user) -> list[dict]:
    """Return status, allowed buckets, lock info, and user's existing pick for 6/10/15/20 overs."""
    next_inn_num, _ = get_next_open_over(match)
    inn = Innings.objects.filter(match=match, innings_number=next_inn_num).first()
    existing_map = {
        mp.milestone_overs: mp
        for mp in MilestonePrediction.objects.filter(
            match=match, user=user, innings=next_inn_num
        )
    }

    items: list[dict] = []
    for ms in MILESTONE_OVERS:
        if ms > match.overs_limit:
            continue
        locked, reason = _is_milestone_locked(match, inn, ms)
        mp = existing_map.get(ms)
        items.append(
            {
                "innings": next_inn_num,
                "milestone_overs": ms,
                "label": MILESTONE_LABELS.get(ms, f"{ms} Overs"),
                "buckets": milestone_bucket_options(ms),
                "is_locked": locked,
                "lock_reason": reason,
                "current_runs": inn.total_runs if inn else 0,
                "current_overs": inn.overs_display if inn else "0.0",
                "user_prediction": (
                    {
                        "id": mp.id,
                        "bucket": mp.bucket,
                        "actual_runs": mp.actual_runs,
                        "actual_bucket": mp.actual_bucket,
                        "points": mp.points,
                        "is_scored": mp.is_scored,
                        "submitted_at": mp.submitted_at.isoformat(),
                    }
                    if mp
                    else None
                ),
            }
        )
    return items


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
    Lock match row, verify the target over is strictly in the future (NOT started/past),
    and enforce uniqueness per (user, match, innings, over).
    """
    match = Match.objects.select_for_update().get(id=match_id)

    if match.status == Match.Status.COMPLETED:
        raise PredictionLockedError("Match is already completed — predictions are closed.")

    if innings_number < match.current_innings_number:
        raise PredictionLockedError(f"Innings {innings_number} is already closed.")

    if innings_number > match.current_innings_number:
        curr_inn = Innings.objects.filter(
            match=match, innings_number=match.current_innings_number
        ).first()
        if not (curr_inn and curr_inn.is_completed and innings_number == match.current_innings_number + 1):
            raise PredictionLockedError(
                f"Innings {innings_number} is not open for predictions yet."
            )

    target_inn = Innings.objects.filter(match=match, innings_number=innings_number).first()
    if target_inn is not None:
        if target_inn.is_completed:
            raise PredictionLockedError(f"Innings {innings_number} is already completed.")
        current_over = (target_inn.legal_balls // 6) + 1
        if over_number < current_over:
            raise PredictionLockedError(
                f"Over {over_number} of innings {innings_number} has already finished — past overs cannot be predicted."
            )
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


@transaction.atomic
def submit_milestone_prediction(
    *,
    user,
    match_id: str,
    innings_number: int,
    milestone_overs: int,
    bucket: str,
) -> MilestonePrediction:
    """Submit a locked-on-start 6/10/15/20-over cumulative score prediction."""
    match = Match.objects.select_for_update().get(id=match_id)

    if milestone_overs not in MILESTONE_OVERS:
        raise PredictionLockedError(
            f"Milestone must be one of {', '.join(str(m) for m in MILESTONE_OVERS)} overs."
        )

    allowed_buckets = milestone_bucket_options(milestone_overs)
    if bucket not in allowed_buckets:
        raise InvalidMilestoneBucketError(
            f"Invalid bucket '{bucket}' for {milestone_overs}-over milestone. Allowed: {', '.join(allowed_buckets)}."
        )

    if match.status == Match.Status.COMPLETED:
        raise PredictionLockedError("Match is already completed — predictions are closed.")

    if innings_number < match.current_innings_number:
        raise PredictionLockedError(f"Innings {innings_number} is already closed.")

    if innings_number > match.current_innings_number:
        curr_inn = Innings.objects.filter(
            match=match, innings_number=match.current_innings_number
        ).first()
        if not (curr_inn and curr_inn.is_completed and innings_number == match.current_innings_number + 1):
            raise PredictionLockedError(
                f"Innings {innings_number} is not open for milestone predictions yet."
            )

    target_inn = Innings.objects.filter(match=match, innings_number=innings_number).first()
    locked, reason = _is_milestone_locked(match, target_inn, milestone_overs)
    if locked:
        raise PredictionLockedError(reason)

    if MilestonePrediction.objects.filter(
        user=user,
        match=match,
        innings=innings_number,
        milestone_overs=milestone_overs,
    ).exists():
        raise DuplicatePredictionError(
            f"You already submitted a {milestone_overs}-over prediction for innings {innings_number}."
        )

    try:
        return MilestonePrediction.objects.create(
            user=user,
            match=match,
            innings=innings_number,
            milestone_overs=milestone_overs,
            bucket=bucket,
        )
    except IntegrityError as exc:
        raise DuplicatePredictionError(
            f"You already submitted a {milestone_overs}-over prediction for innings {innings_number}."
        ) from exc


def score_completed_over(*, match: Match, innings: Innings, over_number: int) -> dict:
    """
    Score all unscored over predictions for a completed over inside the caller's atomic tx.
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
        pred.actual_runs = over_total
        pred.actual_bucket = actual_bucket
        pred.points = calculate_points(pred.bucket, actual_bucket)
        pred.is_scored = True
        to_update.append(pred)

    if to_update:
        Prediction.objects.bulk_update(
            to_update, ["actual_runs", "actual_bucket", "points", "is_scored"]
        )

    return {
        "innings": innings.innings_number,
        "over_number": over_number,
        "over_runs": over_total,
        "actual_bucket": actual_bucket,
        "scored_count": len(to_update),
    }


def score_milestone_predictions(
    *,
    match: Match,
    innings: Innings,
    over_number: int,
    over_completed: bool,
    innings_completed: bool,
) -> int:
    """Score cumulative 6/10/15/20-over milestone predictions strictly from DB innings total."""
    qs = MilestonePrediction.objects.filter(
        match=match,
        innings=innings.innings_number,
        is_scored=False,
    )
    if innings_completed:
        qs = qs.filter(milestone_overs__gte=over_number)
    elif over_completed and over_number in MILESTONE_OVERS:
        qs = qs.filter(milestone_overs=over_number)
    else:
        return 0

    pending = list(qs)
    if not pending:
        return 0

    total_runs = innings.total_runs
    to_update: list[MilestonePrediction] = []
    for mp in pending:
        actual_bucket = milestone_runs_to_bucket(mp.milestone_overs, total_runs)
        mp.actual_runs = total_runs
        mp.actual_bucket = actual_bucket
        mp.points = calculate_milestone_points(
            mp.milestone_overs, mp.bucket, actual_bucket
        )
        mp.is_scored = True
        to_update.append(mp)

    MilestonePrediction.objects.bulk_update(
        to_update, ["actual_runs", "actual_bucket", "points", "is_scored"]
    )
    return len(to_update)


def get_leaderboard(match_id: str) -> list[dict]:
    """Aggregate match leaderboard across both over & milestone predictions."""
    combined: dict[int, dict] = defaultdict(
        lambda: {
            "user_id": 0,
            "name": "",
            "over_points": 0,
            "milestone_points": 0,
            "predictions_count": 0,
            "scored_count": 0,
            "exact_hits": 0,
            "first_submit": None,
        }
    )

    over_rows = (
        Prediction.objects.filter(match_id=match_id)
        .values("user_id", "user__name")
        .annotate(
            total_points=Sum("points"),
            predictions_count=Count("id"),
            scored_count=Count("id", filter=Q(is_scored=True)),
            exact_hits=Count("id", filter=Q(is_scored=True, points=10)),
            first_submit=Min("submitted_at"),
        )
    )
    for row in over_rows:
        entry = combined[row["user_id"]]
        entry["user_id"] = row["user_id"]
        entry["name"] = row["user__name"]
        entry["over_points"] += row["total_points"] or 0
        entry["predictions_count"] += row["predictions_count"]
        entry["scored_count"] += row["scored_count"]
        entry["exact_hits"] += row["exact_hits"]
        fs = row["first_submit"]
        if entry["first_submit"] is None or (fs and fs < entry["first_submit"]):
            entry["first_submit"] = fs

    ms_rows = (
        MilestonePrediction.objects.filter(match_id=match_id)
        .values("user_id", "user__name")
        .annotate(
            total_points=Sum("points"),
            predictions_count=Count("id"),
            scored_count=Count("id", filter=Q(is_scored=True)),
            exact_hits=Count("id", filter=Q(is_scored=True, points=20)),
            first_submit=Min("submitted_at"),
        )
    )
    for row in ms_rows:
        entry = combined[row["user_id"]]
        entry["user_id"] = row["user_id"]
        entry["name"] = row["user__name"]
        entry["milestone_points"] += row["total_points"] or 0
        entry["predictions_count"] += row["predictions_count"]
        entry["scored_count"] += row["scored_count"]
        entry["exact_hits"] += row["exact_hits"]
        fs = row["first_submit"]
        if entry["first_submit"] is None or (fs and fs < entry["first_submit"]):
            entry["first_submit"] = fs

    sorted_rows = sorted(
        combined.values(),
        key=lambda e: (
            -(e["over_points"] + e["milestone_points"]),
            -e["exact_hits"],
            e["first_submit"],
            e["name"],
        ),
    )

    leaderboard: list[dict] = []
    for idx, entry in enumerate(sorted_rows, start=1):
        leaderboard.append(
            {
                "rank": idx,
                "user_id": entry["user_id"],
                "name": entry["name"],
                "points": entry["over_points"] + entry["milestone_points"],
                "over_points": entry["over_points"],
                "milestone_points": entry["milestone_points"],
                "predictions_count": entry["predictions_count"],
                "scored_count": entry["scored_count"],
                "exact_hits": entry["exact_hits"],
            }
        )
    return leaderboard


def get_user_prediction_history(user) -> dict:
    """Return a fan's full cross-match prediction history (over + milestone) & lifetime stats."""
    over_preds = list(
        Prediction.objects.filter(user=user)
        .select_related("match__team_a", "match__team_b")
        .order_by("-submitted_at")
    )
    ms_preds = list(
        MilestonePrediction.objects.filter(user=user)
        .select_related("match__team_a", "match__team_b")
        .order_by("-submitted_at")
    )

    items: list[dict] = []
    over_points = 0
    milestone_points = 0
    scored_count = 0
    pending_count = 0
    exact_hits = 0
    adjacent_hits = 0
    missed_count = 0

    for p in over_preds:
        if p.is_scored:
            scored_count += 1
            over_points += p.points
            if p.points == 10:
                exact_hits += 1
                outcome = "exact"
            elif p.points == 3:
                adjacent_hits += 1
                outcome = "adjacent"
            else:
                missed_count += 1
                outcome = "missed"
        else:
            pending_count += 1
            outcome = "pending"

        items.append(
            {
                "id": f"over-{p.id}",
                "kind": "over",
                "match_id": p.match_id,
                "match_label": f"{p.match.team_a.name} vs {p.match.team_b.name}",
                "innings": p.innings,
                "target_over": p.over_number,
                "target_label": f"Over {p.over_number}",
                "bucket": p.bucket,
                "actual_runs": p.actual_runs,
                "actual_bucket": p.actual_bucket,
                "points": p.points,
                "max_points": 10,
                "is_scored": p.is_scored,
                "outcome": outcome,
                "submitted_at": p.submitted_at.isoformat(),
            }
        )

    for mp in ms_preds:
        if mp.is_scored:
            scored_count += 1
            milestone_points += mp.points
            if mp.points == 20:
                exact_hits += 1
                outcome = "exact"
            elif mp.points == 8:
                adjacent_hits += 1
                outcome = "adjacent"
            else:
                missed_count += 1
                outcome = "missed"
        else:
            pending_count += 1
            outcome = "pending"

        items.append(
            {
                "id": f"milestone-{mp.id}",
                "kind": "milestone",
                "match_id": mp.match_id,
                "match_label": f"{mp.match.team_a.name} vs {mp.match.team_b.name}",
                "innings": mp.innings,
                "target_over": mp.milestone_overs,
                "target_label": f"{mp.milestone_overs} Ov Score",
                "bucket": mp.bucket,
                "actual_runs": mp.actual_runs,
                "actual_bucket": mp.actual_bucket,
                "points": mp.points,
                "max_points": 20,
                "is_scored": mp.is_scored,
                "outcome": outcome,
                "submitted_at": mp.submitted_at.isoformat(),
            }
        )

    items.sort(key=lambda x: x["submitted_at"], reverse=True)
    total_predictions = len(items)
    accuracy_pct = round((exact_hits / scored_count) * 100, 1) if scored_count > 0 else 0.0

    return {
        "summary": {
            "total_points": over_points + milestone_points,
            "over_points": over_points,
            "milestone_points": milestone_points,
            "total_predictions": total_predictions,
            "scored_count": scored_count,
            "pending_count": pending_count,
            "exact_hits": exact_hits,
            "adjacent_hits": adjacent_hits,
            "missed_count": missed_count,
            "accuracy_pct": accuracy_pct,
        },
        "predictions": items,
    }
