"""Builds verified, factual match snapshots strictly from PostgreSQL."""

from django.db.models import Sum

from matches.models import Ball, Match
from matches.services import compute_innings_stats, compute_tournament_standings


def build_match_context(match: Match) -> dict:
    """Return a clean JSON-serializable snapshot of verified match & tournament facts."""
    innings_list = list(
        match.innings.select_related("batting_team", "bowling_team")
        .order_by("-innings_number")[:2]
    )
    innings_list.reverse()
    current = next(
        (i for i in innings_list if i.innings_number == match.current_innings_number),
        innings_list[-1] if innings_list else None,
    )

    stats = compute_innings_stats(current) if current else {"batting": [], "bowling": []}

    # Exact per-over totals (includes extras) for current innings.
    over_totals: dict[str, int] = {}
    if current:
        rows = (
            Ball.objects.filter(match=match, innings=current)
            .values("over_number")
            .annotate(runs=Sum("total_runs"))
            .order_by("over_number")
        )
        for row in rows:
            over_totals[str(row["over_number"])] = row["runs"] or 0

    recent_qs = (
        Ball.objects.filter(match=match)
        .select_related("innings")
        .order_by("-seq")[:10]
    )
    recent_balls = [
        {
            "seq": b.seq,
            "innings": b.innings.innings_number,
            "over": f"{b.over_number}.{b.ball_in_over}",
            "batter": b.batter_name,
            "bowler": b.bowler_name,
            "total_runs": b.total_runs,
            "batter_runs": b.batter_runs,
            "extras_runs": b.extras_runs,
            "extra_type": b.extra_type,
            "is_wicket": b.is_wicket,
            "wicket_type": b.wicket_type,
            "delivery_type": b.delivery_type,
        }
        for b in reversed(list(recent_qs))
    ]

    last_ball = recent_balls[-1] if recent_balls else None

    # Verified tournament standings & records from persisted completed matches.
    tournament = compute_tournament_standings()
    team_records = [
        row
        for row in tournament["standings"]
        if row["team_id"] in {match.team_a_id, match.team_b_id}
    ]

    return {
        "match_id": match.id,
        "status": match.status,
        "match_type": match.match_type,
        "overs_limit": match.overs_limit,
        "venue": match.venue,
        "team_a": match.team_a.name,
        "team_b": match.team_b.name,
        "total_balls_recorded": Ball.objects.filter(match=match).count(),
        "current_innings": (
            {
                "innings_number": current.innings_number,
                "batting_team": current.batting_team.name,
                "bowling_team": current.bowling_team.name,
                "total_runs": current.total_runs,
                "wickets": current.wickets,
                "legal_balls": current.legal_balls,
                "overs": current.overs_display,
                "current_run_rate": current.current_run_rate,
                "is_completed": current.is_completed,
            }
            if current
            else None
        ),
        "batting": stats["batting"],
        "bowling": stats["bowling"],
        "over_totals": over_totals,
        "last_ball": last_ball,
        "recent_balls": recent_balls,
        "tournament_records": tournament["records"],
        "tournament_standings": tournament["standings"],
        "team_records": team_records,
        "unavailable_data_note": (
            "Weather, pitch moisture, stadium attendance/crowd size, toss decision, "
            "umpires, win probability, external historical stadium records, player career "
            "statistics, and future outcomes are NOT stored in the database and are unavailable."
        ),
    }
