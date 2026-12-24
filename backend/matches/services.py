"""Transaction-safe match orchestration, demo seeding, and scoreboard aggregation."""

from collections import defaultdict
import random

from django.core.management import call_command
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from matches.models import Ball, Innings, Match
from matches.scoring import (
    DeliveryOutcome,
    apply_delivery,
    build_fallback_commentary,
    compute_run_rate,
    format_overs,
    generate_random_delivery,
)
from players.models import Player
from realtime.broadcast import broadcast_match_event, broadcast_payload, serialize_ball_event
from teams.models import Team


def _team_roster(team: Team) -> list[Player]:
    return list(
        Player.objects.filter(team_entries__team=team)
        .distinct()
        .order_by("id")
    )


def ensure_demo_match() -> Match:
    """Idempotently seed clubs + demo match ('demo') and two upcoming preview fixtures."""
    if Team.objects.count() < 2:
        call_command("seed_directory", stdout=None)

    falcons = Team.objects.filter(external_id="kb-club-deccan-falcons").first() or Team.objects.order_by("id").first()
    cobras = Team.objects.filter(external_id="kb-club-kalinga-cobras").first() or Team.objects.exclude(id=falcons.id).order_by("id").first()

    demo, _ = Match.objects.get_or_create(
        id="demo",
        defaults={
            "team_a": falcons,
            "team_b": cobras,
            "status": Match.Status.LIVE,
            "match_type": Match.MatchType.DEMO,
            "overs_limit": 20,
            "venue": "Central Stadium, Hyderabad",
            "start_time": timezone.now(),
            "current_innings_number": 1,
            "simulator_running": False,
        },
    )

    Innings.objects.get_or_create(
        match=demo,
        innings_number=1,
        defaults={
            "batting_team": demo.team_a,
            "bowling_team": demo.team_b,
        },
    )

    # Create two additional upcoming fixtures if those teams exist.
    stallions = Team.objects.filter(external_id="kb-club-western-stallions").first()
    panthers = Team.objects.filter(external_id="kb-club-himalayan-panthers").first()
    roar = Team.objects.filter(external_id="kb-club-bengal-roar").first()

    if stallions and panthers:
        Match.objects.get_or_create(
            id="fixture-ws-hp",
            defaults={
                "team_a": stallions,
                "team_b": panthers,
                "status": Match.Status.UPCOMING,
                "match_type": Match.MatchType.ODI,
                "overs_limit": 50,
                "venue": "Highland Ground, Mumbai",
                "current_innings_number": 1,
            },
        )
    if roar and falcons:
        Match.objects.get_or_create(
            id="fixture-br-df",
            defaults={
                "team_a": roar,
                "team_b": falcons,
                "status": Match.Status.UPCOMING,
                "match_type": Match.MatchType.T20,
                "overs_limit": 20,
                "venue": "Riverfront Arena, Kolkata",
                "current_innings_number": 1,
            },
        )

    return demo


def _pick_players(innings: Innings, next_seq: int) -> tuple[Player | None, str, Player | None, str]:
    batters = _team_roster(innings.batting_team)
    bowlers = _team_roster(innings.bowling_team)

    if batters:
        # Rotate batters realistically as wickets fall
        batter_idx = (innings.wickets + ((next_seq - 1) % 2)) % len(batters)
        batter = batters[batter_idx]
        batter_name = batter.name
    else:
        batter = None
        batter_name = f"{innings.batting_team.short_name or 'BAT'} Batter {innings.wickets + 1}"

    if bowlers:
        # Rotate bowler every over
        bowler_list = [p for p in bowlers if "bowler" in p.role.lower() or "allrounder" in p.role.lower()] or bowlers
        over_idx = innings.legal_balls // 6
        bowler = bowler_list[over_idx % len(bowler_list)]
        bowler_name = bowler.name
    else:
        bowler = None
        bowler_name = f"{innings.bowling_team.short_name or 'BWL'} Bowler {(innings.legal_balls // 6) + 1}"

    return batter, batter_name, bowler, bowler_name


@transaction.atomic
def record_delivery(
    match_id: str,
    *,
    outcome: DeliveryOutcome | None = None,
    rng: random.Random | None = None,
    continuous_demo: bool = True,
) -> Ball:
    """
    Persist one delivery atomically with row-level lock and monotonic seq number.
    Broadcasts to Channels strictly via transaction.on_commit(...).
    """
    match = Match.objects.select_for_update().get(id=match_id)

    innings, _ = Innings.objects.select_for_update().get_or_create(
        match=match,
        innings_number=match.current_innings_number,
        defaults={
            "batting_team": match.team_a if match.current_innings_number % 2 == 1 else match.team_b,
            "bowling_team": match.team_b if match.current_innings_number % 2 == 1 else match.team_a,
        },
    )

    if innings.is_completed:
        if not continuous_demo and match.current_innings_number >= 2:
            raise ValueError("Match is already completed.")
        next_inn_num = match.current_innings_number + 1
        match.current_innings_number = next_inn_num
        match.save(update_fields=["current_innings_number", "updated_at"])
        batting = match.team_b if innings.batting_team_id == match.team_a_id else match.team_a
        bowling = match.team_a if batting.id == match.team_b_id else match.team_b
        innings = Innings.objects.create(
            match=match,
            innings_number=next_inn_num,
            batting_team=batting,
            bowling_team=bowling,
        )

    max_seq = Ball.objects.filter(match=match).aggregate(m=Max("seq"))["m"] or 0
    next_seq = max_seq + 1

    delivery = outcome or generate_random_delivery(rng=rng)
    batter, batter_name, bowler, bowler_name = _pick_players(innings, next_seq)

    applied = apply_delivery(
        total_runs=innings.total_runs,
        wickets=innings.wickets,
        legal_balls=innings.legal_balls,
        overs_limit=match.overs_limit,
        outcome=delivery,
    )

    commentary = build_fallback_commentary(
        batter_name=batter_name,
        bowler_name=bowler_name,
        outcome=delivery,
    )

    ball = Ball.objects.create(
        match=match,
        innings=innings,
        seq=next_seq,
        over_number=applied.over_number,
        ball_in_over=applied.ball_in_over,
        batter=batter,
        bowler=bowler,
        batter_name=batter_name,
        bowler_name=bowler_name,
        batter_runs=delivery.batter_runs,
        extras_runs=delivery.extras_runs,
        total_runs=delivery.total_runs,
        extra_type=delivery.extra_type,
        is_legal=delivery.is_legal,
        is_wicket=delivery.is_wicket,
        wicket_type=delivery.wicket_type,
        delivery_type=delivery.delivery_type,
        fallback_commentary=commentary,
        commentary_text=commentary,
        commentary_status=Ball.CommentaryStatus.FALLBACK,
    )

    innings.total_runs = applied.new_total_runs
    innings.wickets = applied.new_wickets
    innings.legal_balls = applied.new_legal_balls
    innings.is_completed = applied.innings_completed
    innings.save(
        update_fields=["total_runs", "wickets", "legal_balls", "is_completed", "updated_at"]
    )

    if match.status != Match.Status.LIVE:
        match.status = Match.Status.LIVE
        match.save(update_fields=["status", "updated_at"])

    # Score completed over's predictions atomically and schedule leaderboard broadcast post-commit.
    leaderboard_event: dict | None = None
    if applied.over_completed:
        from predictions.services import get_leaderboard, score_completed_over

        score_summary = score_completed_over(
            match=match,
            innings=innings,
            over_number=applied.over_number,
        )
        if score_summary["scored_count"] > 0:
            leaderboard_event = {
                "type": "leaderboard",
                "match_id": match.id,
                "over_summary": score_summary,
                "leaderboard": get_leaderboard(match.id),
            }

    # Bind the updated innings explicitly & snapshot immutable payload before commit.
    ball.innings = innings
    event_payload = serialize_ball_event(ball)
    match_id_snapshot = match.id

    # Never broadcast before PostgreSQL commits the transaction!
    def _post_commit():
        broadcast_payload(match_id_snapshot, event_payload)
        if leaderboard_event is not None:
            broadcast_match_event(match_id_snapshot, leaderboard_event)

    transaction.on_commit(_post_commit)
    return ball


def compute_innings_stats(innings: Innings) -> dict:
    """Derive exact batting & bowling scorecards strictly from persisted Ball rows."""
    balls = Ball.objects.filter(innings=innings).order_by("seq")

    batting_map: dict[str, dict] = defaultdict(
        lambda: {"name": "", "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "out": False, "dismissal": ""}
    )
    bowling_map: dict[str, dict] = defaultdict(
        lambda: {"name": "", "legal_balls": 0, "runs": 0, "wickets": 0, "wides": 0, "no_balls": 0}
    )

    for b in balls:
        b_name = b.batter_name or "Batter"
        bat = batting_map[b_name]
        bat["name"] = b_name
        bat["runs"] += b.batter_runs
        # Wides do not count as a ball faced by the batter.
        if b.extra_type != Ball.ExtraType.WIDE:
            bat["balls"] += 1
        if b.batter_runs == 4:
            bat["fours"] += 1
        if b.batter_runs == 6:
            bat["sixes"] += 1
        if b.is_wicket:
            bat["out"] = True
            bat["dismissal"] = b.wicket_type.replace("_", " ") or "out"

        bw_name = b.bowler_name or "Bowler"
        bowl = bowling_map[bw_name]
        bowl["name"] = bw_name
        if b.is_legal:
            bowl["legal_balls"] += 1
        # Byes & leg-byes do not count against the bowler's conceded runs.
        if b.extra_type not in {Ball.ExtraType.BYE, Ball.ExtraType.LEG_BYE}:
            bowl["runs"] += b.total_runs
        if b.extra_type == Ball.ExtraType.WIDE:
            bowl["wides"] += 1
        if b.extra_type == Ball.ExtraType.NO_BALL:
            bowl["no_balls"] += 1
        if b.is_wicket and b.wicket_type != "run_out":
            bowl["wickets"] += 1

    batting_rows = [
        {
            **row,
            "strike_rate": round((row["runs"] * 100) / row["balls"], 1) if row["balls"] > 0 else 0.0,
        }
        for row in batting_map.values()
    ]
    bowling_rows = [
        {
            "name": row["name"],
            "overs": format_overs(row["legal_balls"]),
            "runs": row["runs"],
            "wickets": row["wickets"],
            "wides": row["wides"],
            "no_balls": row["no_balls"],
            "economy": compute_run_rate(row["runs"], row["legal_balls"]),
        }
        for row in bowling_map.values()
    ]

    return {"batting": batting_rows, "bowling": bowling_rows}
