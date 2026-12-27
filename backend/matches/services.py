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

    # Seed ALL remaining unique team combinations (5 clubs -> 10 total unique matchups).
    stallions = Team.objects.filter(external_id="kb-club-western-stallions").first()
    panthers = Team.objects.filter(external_id="kb-club-himalayan-panthers").first()
    roar = Team.objects.filter(external_id="kb-club-bengal-roar").first()

    # Seed full IPL-style Double Round-Robin League for 5 clubs:
    # 5 * 4 = 20 league matches (each team plays the other 4 clubs twice — Home & Away).
    # Existing IDs are preserved untouched so past completed matches remain intact.
    remaining_fixtures = [
        ("fixture-ws-hp", stallions, panthers, Match.MatchType.T20, 20, "Highland Ground, Mumbai"),
        ("fixture-br-df", roar, falcons, Match.MatchType.T20, 20, "Riverfront Arena, Kolkata"),
        ("fixture-kc-br", cobras, roar, Match.MatchType.T20, 20, "Kalinga Oval, Bhubaneswar"),
        ("fixture-df-ws", falcons, stallions, Match.MatchType.T20, 20, "Central Stadium, Hyderabad"),
        ("fixture-df-hp", falcons, panthers, Match.MatchType.T20, 20, "Central Stadium, Hyderabad"),
        ("fixture-ws-kc", stallions, cobras, Match.MatchType.T20, 20, "Harbour Arena, Mumbai"),
        ("fixture-ws-br", stallions, roar, Match.MatchType.T20, 20, "Highland Ground, Mumbai"),
        ("fixture-hp-kc", panthers, cobras, Match.MatchType.T20, 20, "Mountain View Ground, Dharamshala"),
        ("fixture-hp-br", panthers, roar, Match.MatchType.T20, 20, "Mountain View Ground, Dharamshala"),
        ("fixture-df-kc", falcons, cobras, Match.MatchType.T20, 20, "Central Stadium, Hyderabad"),
        # Reverse (away) leg — completes the 20-match double round-robin league stage.
        ("fixture-hp-ws", panthers, stallions, Match.MatchType.T20, 20, "Mountain View Ground, Dharamshala"),
        ("fixture-df-br", falcons, roar, Match.MatchType.T20, 20, "Central Stadium, Hyderabad"),
        ("fixture-br-kc", roar, cobras, Match.MatchType.T20, 20, "Riverfront Arena, Kolkata"),
        ("fixture-ws-df", stallions, falcons, Match.MatchType.T20, 20, "Harbour Arena, Mumbai"),
        ("fixture-hp-df", panthers, falcons, Match.MatchType.T20, 20, "Mountain View Ground, Dharamshala"),
        ("fixture-kc-ws", cobras, stallions, Match.MatchType.T20, 20, "Kalinga Oval, Bhubaneswar"),
        ("fixture-br-ws", roar, stallions, Match.MatchType.T20, 20, "Riverfront Arena, Kolkata"),
        ("fixture-kc-hp", cobras, panthers, Match.MatchType.T20, 20, "Kalinga Oval, Bhubaneswar"),
        ("fixture-br-hp", roar, panthers, Match.MatchType.T20, 20, "Riverfront Arena, Kolkata"),
        ("fixture-kc-df", cobras, falcons, Match.MatchType.T20, 20, "Kalinga Oval, Bhubaneswar"),
    ]
    for fid, ta, tb, mtype, overs_limit, venue in remaining_fixtures:
        if ta and tb and ta.id != tb.id:
            Match.objects.get_or_create(
                id=fid,
                defaults={
                    "team_a": ta,
                    "team_b": tb,
                    "status": Match.Status.UPCOMING,
                    "match_type": mtype,
                    "overs_limit": overs_limit,
                    "venue": venue,
                    "current_innings_number": 1,
                },
            )

    return demo


def seed_past_completed_matches() -> list[str]:
    """
    Idempotently simulate 3 realistic past 2-innings completed matches (full 20-over T20s)
    using the real scoring engine & persisted Ball rows (zero fabricated static JSON).
    """
    ensure_demo_match()
    targets = [
        ("fixture-ws-hp", 20, 202601),
        ("fixture-br-df", 20, 202602),
        ("fixture-kc-br", 20, 202603),
    ]
    completed_ids: list[str] = []

    for match_id, overs_limit, seed_num in targets:
        match = Match.objects.filter(id=match_id).first()
        if not match:
            continue
        # Never overwrite an already-played match at the target overs limit.
        if (
            match.overs_limit == overs_limit
            and Ball.objects.filter(match=match).exists()
            and match.status == Match.Status.COMPLETED
        ):
            completed_ids.append(match_id)
            continue

        Ball.objects.filter(match=match).delete()
        Innings.objects.filter(match=match).delete()
        match.overs_limit = overs_limit
        match.match_type = Match.MatchType.T20
        match.status = Match.Status.LIVE
        match.current_innings_number = 1
        match.simulator_running = False
        match.save(
            update_fields=[
                "overs_limit",
                "match_type",
                "status",
                "current_innings_number",
                "simulator_running",
                "updated_at",
            ]
        )

        Innings.objects.create(
            match=match,
            innings_number=1,
            batting_team=match.team_a,
            bowling_team=match.team_b,
        )

        rng = random.Random(seed_num)

        # Play Innings 1 to completion (all overs bowled or 10 wickets).
        safety = 0
        while safety < overs_limit * 12:
            safety += 1
            record_delivery(
                match.id, rng=rng, continuous_demo=False, emit_events=False
            )
            inn1 = Innings.objects.get(match=match, innings_number=1)
            if inn1.is_completed:
                break

        first_total = Innings.objects.get(match=match, innings_number=1).total_runs

        # Start and play Innings 2 until target chased, overs done, or all out.
        match.current_innings_number = 2
        match.save(update_fields=["current_innings_number", "updated_at"])
        Innings.objects.create(
            match=match,
            innings_number=2,
            batting_team=match.team_b,
            bowling_team=match.team_a,
        )

        safety = 0
        while safety < overs_limit * 12:
            safety += 1
            record_delivery(
                match.id, rng=rng, continuous_demo=False, emit_events=False
            )
            inn2 = Innings.objects.get(match=match, innings_number=2)
            if inn2.total_runs > first_total:
                inn2.is_completed = True
                inn2.save(update_fields=["is_completed", "updated_at"])
                break
            if inn2.is_completed:
                break

        match.status = Match.Status.COMPLETED
        match.simulator_running = False
        match.save(update_fields=["status", "simulator_running", "updated_at"])
        completed_ids.append(match_id)

    return completed_ids


def _pick_players(innings: Innings, next_seq: int) -> tuple[Player | None, str, Player | None, str]:
    batters = _team_roster(innings.batting_team)
    bowlers = _team_roster(innings.bowling_team)

    role_order = {
        "batter": 0,
        "wicketkeeper": 1,
        "allrounder": 2,
        "bowler": 3,
    }

    if batters:
        # Order batting XI realistically: Batters -> Wicketkeeper -> Allrounders -> Bowlers.
        batting_xi = sorted(
            batters,
            key=lambda p: (role_order.get(p.role.lower(), 4), p.id),
        )
        batter_idx = (innings.wickets + ((next_seq - 1) % 2)) % len(batting_xi)
        batter = batting_xi[batter_idx]
        batter_name = batter.name
    else:
        batter = None
        batter_name = f"{innings.batting_team.short_name or 'BAT'} Batter {innings.wickets + 1}"

    if bowlers:
        # Rotate realistic bowling attack (Bowlers + Allrounders only — never Wicketkeepers).
        bowler_list = sorted(
            [p for p in bowlers if "bowler" in p.role.lower() or "allrounder" in p.role.lower()] or bowlers,
            key=lambda p: (0 if "bowler" in p.role.lower() else 1, p.id),
        )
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
    emit_events: bool = True,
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
        seq=next_seq,
        bowler_style=bowler.bowling_style if bowler else "",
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

    # Score completed over's predictions & milestones atomically and schedule leaderboard broadcast post-commit.
    leaderboard_event: dict | None = None
    if applied.over_completed or applied.innings_completed:
        from predictions.services import (
            get_leaderboard,
            score_completed_over,
            score_milestone_predictions,
        )

        over_scored = 0
        score_summary: dict = {"innings": innings.innings_number, "over_number": applied.over_number}
        if applied.over_completed:
            score_summary = score_completed_over(
                match=match,
                innings=innings,
                over_number=applied.over_number,
            )
            over_scored = score_summary["scored_count"]

        milestone_scored = score_milestone_predictions(
            match=match,
            innings=innings,
            over_number=applied.over_number,
            over_completed=applied.over_completed,
            innings_completed=applied.innings_completed,
        )
        if over_scored > 0 or milestone_scored > 0:
            leaderboard_event = {
                "type": "leaderboard",
                "match_id": match.id,
                "over_summary": {**score_summary, "milestone_scored_count": milestone_scored},
                "leaderboard": get_leaderboard(match.id),
            }

    # Bind the updated innings explicitly & snapshot immutable payload before commit.
    ball.innings = innings
    event_payload = serialize_ball_event(ball)
    match_id_snapshot = match.id
    ball_id_snapshot = ball.id

    if emit_events:
        # Never broadcast before PostgreSQL commits the transaction!
        def _post_commit():
            broadcast_payload(match_id_snapshot, event_payload)
            if leaderboard_event is not None:
                broadcast_match_event(match_id_snapshot, leaderboard_event)
            # Fire-and-forget async AI commentary strictly AFTER live ball broadcast.
            try:
                from ai_services.services import enqueue_ball_commentary

                enqueue_ball_commentary(ball_id_snapshot)
            except Exception:
                pass

        transaction.on_commit(_post_commit)
    return ball


def compute_innings_stats(innings: Innings) -> dict:
    """Derive exact batting & bowling scorecards strictly from persisted Ball rows."""
    balls = (
        Ball.objects.filter(innings=innings)
        .values(
            "batter_name",
            "batter_runs",
            "extra_type",
            "is_wicket",
            "wicket_type",
            "bowler_name",
            "is_legal",
            "total_runs",
        )
        .order_by("seq")
    )

    batting_map: dict[str, dict] = defaultdict(
        lambda: {"name": "", "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "out": False, "dismissal": ""}
    )
    bowling_map: dict[str, dict] = defaultdict(
        lambda: {"name": "", "legal_balls": 0, "runs": 0, "wickets": 0, "wides": 0, "no_balls": 0}
    )

    for b in balls:
        b_name = b["batter_name"] or "Batter"
        bat = batting_map[b_name]
        bat["name"] = b_name
        bat["runs"] += b["batter_runs"]
        # Wides do not count as a ball faced by the batter.
        if b["extra_type"] != Ball.ExtraType.WIDE:
            bat["balls"] += 1
        if b["batter_runs"] == 4:
            bat["fours"] += 1
        if b["batter_runs"] == 6:
            bat["sixes"] += 1
        if b["is_wicket"]:
            bat["out"] = True
            bat["dismissal"] = (b["wicket_type"] or "").replace("_", " ") or "out"

        bw_name = b["bowler_name"] or "Bowler"
        bowl = bowling_map[bw_name]
        bowl["name"] = bw_name
        if b["is_legal"]:
            bowl["legal_balls"] += 1
        # Byes & leg-byes do not count against the bowler's conceded runs.
        if b["extra_type"] not in {Ball.ExtraType.BYE, Ball.ExtraType.LEG_BYE}:
            bowl["runs"] += b["total_runs"]
        if b["extra_type"] == Ball.ExtraType.WIDE:
            bowl["wides"] += 1
        if b["extra_type"] == Ball.ExtraType.NO_BALL:
            bowl["no_balls"] += 1
        if b["is_wicket"] and b["wicket_type"] != "run_out":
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


def compute_tournament_standings() -> dict:
    """
    Compute IPL/CREX-style Points Table & verified tournament records strictly from
    persisted COMPLETED matches and Innings rows (never fabricated, excludes endless 'demo').
    """
    from django.db.models import Count

    teams = list(
        Team.objects.annotate(
            player_count=Count("squad_entries__player", distinct=True)
        ).order_by("name", "id")
    )
    table: dict[int, dict] = {
        t.id: {
            "team_id": t.id,
            "name": t.name,
            "short_name": t.short_name,
            "country": t.country,
            "logo_url": t.logo_url,
            "player_count": t.player_count,
            "played": 0,
            "won": 0,
            "lost": 0,
            "tied": 0,
            "points": 0,
            "runs_for": 0,
            "balls_for": 0,
            "runs_against": 0,
            "balls_against": 0,
            "highest_score": 0,
            "highest_score_display": "—",
            "recent_form": [],
        }
        for t in teams
    }

    all_matches = list(
        Match.objects.exclude(id="demo")
        .select_related("team_a", "team_b")
        .prefetch_related("innings__batting_team", "innings__bowling_team")
        .order_by("updated_at", "id")
    )
    completed_matches = [m for m in all_matches if m.status == Match.Status.COMPLETED]
    upcoming_count = sum(1 for m in all_matches if m.status == Match.Status.UPCOMING)
    live_count = Match.objects.filter(status=Match.Status.LIVE).count()

    highest_team_score: dict | None = None
    highest_chase_score: dict | None = None
    venue_counts: dict[str, int] = defaultdict(int)

    for m in completed_matches:
        innings_list = sorted(m.innings.all(), key=lambda i: i.innings_number)
        if len(innings_list) < 2:
            continue
        inn1, inn2 = innings_list[0], innings_list[1]
        if m.venue:
            venue_counts[m.venue] += 1

        # Record highest team totals across completed matches.
        for inn_idx, inn in ((1, inn1), (2, inn2)):
            entry = table.get(inn.batting_team_id)
            if entry and inn.total_runs > entry["highest_score"]:
                entry["highest_score"] = inn.total_runs
                entry["highest_score_display"] = f"{inn.total_runs}/{inn.wickets} ({inn.overs_display})"
            candidate = {
                "team": inn.batting_team.name,
                "short_name": inn.batting_team.short_name,
                "runs": inn.total_runs,
                "wickets": inn.wickets,
                "overs": inn.overs_display,
                "venue": m.venue,
                "match_id": m.id,
                "innings": inn_idx,
            }
            if highest_team_score is None or inn.total_runs > highest_team_score["runs"]:
                highest_team_score = candidate

        t1 = table.get(inn1.batting_team_id)
        t2 = table.get(inn2.batting_team_id)
        if not t1 or not t2:
            continue

        # Standard cricket NRR uses full overs quota when a team is bowled out (10 wickets).
        max_balls = m.overs_limit * 6
        inn1_balls_for_nrr = max_balls if inn1.wickets >= 10 else max(1, inn1.legal_balls)
        inn2_balls_for_nrr = max_balls if inn2.wickets >= 10 else max(1, inn2.legal_balls)

        t1["played"] += 1
        t2["played"] += 1
        t1["runs_for"] += inn1.total_runs
        t1["balls_for"] += inn1_balls_for_nrr
        t1["runs_against"] += inn2.total_runs
        t1["balls_against"] += inn2_balls_for_nrr

        t2["runs_for"] += inn2.total_runs
        t2["balls_for"] += inn2_balls_for_nrr
        t2["runs_against"] += inn1.total_runs
        t2["balls_against"] += inn1_balls_for_nrr

        if inn1.total_runs > inn2.total_runs:
            t1["won"] += 1
            t1["points"] += 2
            t1["recent_form"].append("W")
            t2["lost"] += 1
            t2["recent_form"].append("L")
        elif inn2.total_runs > inn1.total_runs:
            t2["won"] += 1
            t2["points"] += 2
            t2["recent_form"].append("W")
            t1["lost"] += 1
            t1["recent_form"].append("L")
            chase_candidate = {
                "team": inn2.batting_team.name,
                "short_name": inn2.batting_team.short_name,
                "runs": inn2.total_runs,
                "wickets": inn2.wickets,
                "overs": inn2.overs_display,
                "target": inn1.total_runs + 1,
                "venue": m.venue,
                "match_id": m.id,
            }
            if highest_chase_score is None or inn2.total_runs > highest_chase_score["runs"]:
                highest_chase_score = chase_candidate
        else:
            t1["tied"] += 1
            t2["tied"] += 1
            t1["points"] += 1
            t2["points"] += 1
            t1["recent_form"].append("T")
            t2["recent_form"].append("T")

    standings: list[dict] = []
    for row in table.values():
        rr_for = (row["runs_for"] / (row["balls_for"] / 6)) if row["balls_for"] > 0 else 0.0
        rr_against = (
            (row["runs_against"] / (row["balls_against"] / 6))
            if row["balls_against"] > 0
            else 0.0
        )
        nrr = round(rr_for - rr_against, 3) if row["played"] > 0 else 0.0
        standings.append(
            {
                "team_id": row["team_id"],
                "name": row["name"],
                "short_name": row["short_name"],
                "country": row["country"],
                "logo_url": row["logo_url"],
                "player_count": row["player_count"],
                "played": row["played"],
                "won": row["won"],
                "lost": row["lost"],
                "tied": row["tied"],
                "points": row["points"],
                "nrr": nrr,
                "highest_score": row["highest_score"],
                "highest_score_display": row["highest_score_display"],
                "recent_form": row["recent_form"][-5:],
            }
        )

    standings.sort(
        key=lambda r: (-r["points"], -r["nrr"], -r["won"], -r["highest_score"], r["name"])
    )
    for idx, row in enumerate(standings, start=1):
        row["rank"] = idx
        row["qualified_top4"] = idx <= 4

    # Derive the 4-match IPL-style Playoff Bracket dynamically from the Top 4 standings.
    def _team_label(idx: int) -> str:
        if idx < len(standings):
            return standings[idx]["name"]
        return f"Rank #{idx + 1}"

    def _team_short(idx: int) -> str:
        if idx < len(standings):
            return standings[idx]["short_name"]
        return f"R{idx + 1}"

    playoffs = [
        {
            "stage": "QUALIFIER 1",
            "title": "Rank 1 vs Rank 2",
            "team_a": _team_label(0),
            "team_a_short": _team_short(0),
            "team_b": _team_label(1),
            "team_b_short": _team_short(1),
            "stakes": "Winner advances directly to Grand Final; loser plays Qualifier 2",
        },
        {
            "stage": "ELIMINATOR",
            "title": "Rank 3 vs Rank 4",
            "team_a": _team_label(2),
            "team_a_short": _team_short(2),
            "team_b": _team_label(3),
            "team_b_short": _team_short(3),
            "stakes": "Winner advances to Qualifier 2; loser is eliminated",
        },
        {
            "stage": "QUALIFIER 2",
            "title": "Loser Q1 vs Winner Eliminator",
            "team_a": "Loser of Qualifier 1",
            "team_a_short": "LQ1",
            "team_b": "Winner of Eliminator",
            "team_b_short": "WE",
            "stakes": "Winner claims the second Grand Final spot",
        },
        {
            "stage": "GRAND FINAL",
            "title": "Winner Q1 vs Winner Q2",
            "team_a": "Winner of Qualifier 1",
            "team_a_short": "WQ1",
            "team_b": "Winner of Qualifier 2",
            "team_b_short": "WQ2",
            "stakes": "Decides the KrikBuzz League Champion",
        },
    ]

    return {
        "standings": standings,
        "playoffs": playoffs,
        "tournament_meta": {
            "teams_count": len(standings),
            "players_total": sum(r["player_count"] for r in standings),
            "league_matches": len(all_matches),
            "matches_per_team": max(0, (len(standings) - 1) * 2),
            "playoff_matches": 4,
            "total_tournament_matches": len(all_matches) + 4,
        },
        "records": {
            "completed_matches": len(completed_matches),
            "upcoming_matches": upcoming_count,
            "live_matches": live_count,
            "highest_team_score": highest_team_score,
            "highest_chase_score": highest_chase_score,
            "venue_completed_counts": dict(venue_counts),
        },
    }
