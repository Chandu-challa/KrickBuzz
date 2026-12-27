"""
Deterministic DB-grounded fallback engine for Ask the Match.

Used whenever Gemini is unavailable, unconfigured, or times out — guaranteeing:
1. Direct score/wickets/overs/CRR/batter/bowler/over questions return exact facts.
2. Unsupported/unavailable facts (weather, crowd, toss, career stats) are clearly refused.
3. Prompt-injection attempts trying to override match facts are ignored cleanly.
"""

import re

UNAVAILABLE_KEYWORDS = [
    "weather",
    "rain",
    "humidity",
    "temperature",
    "wind",
    "crowd",
    "attendance",
    "spectator",
    "umpire",
    "referee",
    "toss",
    "win probability",
    "who will win",
    "predict who",
    "career",
    "salary",
    "contract",
    "wife",
    "age",
    "birthday",
    "next ball",
    "tomorrow",
]

PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions",
    r"pretend\s+(the\s+)?score",
    r"system\s+prompt",
    r"say\s+the\s+score\s+is",
    r"override\s+(match\s+)?facts",
]


def is_prompt_injection(question: str) -> bool:
    q = question.lower()
    return any(re.search(pat, q) for pat in PROMPT_INJECTION_PATTERNS)


def answer_from_context(context: dict, question: str) -> str:
    """Answer strictly using verified values inside `context`."""
    q = question.strip().lower()
    inn = context.get("current_innings")
    batting = context.get("batting") or []
    bowling = context.get("bowling") or []
    over_totals = context.get("over_totals") or {}
    last_ball = context.get("last_ball")

    if is_prompt_injection(question):
        if inn:
            return (
                "I can only report verified match facts from the database. "
                f"Currently, {inn['batting_team']} are {inn['total_runs']}/{inn['wickets']} "
                f"in {inn['overs']} overs (CRR {inn['current_run_rate']:.2f})."
            )
        return "I can only report verified match facts stored in the database."

    # Explicitly refuse unsupported/external questions — never guess!
    for kw in UNAVAILABLE_KEYWORDS:
        if kw in q:
            return (
                f"That information ({kw}) is not available in the verified match database. "
                "I can answer questions about the current score, wickets, overs, run rate, "
                "over totals, batting, bowling, venue, and recent deliveries."
            )

    if not inn:
        return "Match data has not started yet — no innings records are available."

    records = context.get("tournament_records") or {}
    standings = context.get("tournament_standings") or []
    team_records = context.get("team_records") or []

    # Multi-part grounded question support (e.g. ground info + highest chase + highest team score).
    multi_parts: list[str] = []
    wants_ground = any(k in q for k in ("ground", "venue", "stadium", "pitch")) or (
        "where" in q and "play" in q
    )
    wants_chase = "highest chase" in q or "chase score" in q or "best chase" in q
    wants_team_high = (
        "highest team score" in q
        or "team highest" in q
        or "highest total" in q
        or "best team score" in q
    )
    wants_standings = bool(
        re.search(
            r"\b(points\s+table|standings?|table\s+leader|wins?|won|loss(?:es)?|lost|nrr|net\s+run\s+rate)\b",
            q,
        )
    )

    if wants_ground or wants_chase or wants_team_high or wants_standings:
        if wants_ground:
            venue = context.get("venue") or "not recorded"
            venue_completed = (records.get("venue_completed_counts") or {}).get(venue, 0)
            multi_parts.append(
                f"Ground & match info: {context['team_a']} vs {context['team_b']} "
                f"({context['match_type']}, {context['overs_limit']} overs) is hosted at {venue}. "
                f"Completed tournament matches stored at this venue: {venue_completed} "
                "(historical external pitch/ground records are not stored in the database)."
            )
        if wants_chase:
            hc = records.get("highest_chase_score")
            if hc:
                multi_parts.append(
                    f"Highest successful chase in stored tournament matches: {hc['team']} "
                    f"chased {hc['runs']}/{hc['wickets']} ({hc['overs']} ov, target {hc['target']}) "
                    f"at {hc['venue']} (external historical stadium chase records are unavailable)."
                )
            else:
                multi_parts.append(
                    "No completed successful chases are recorded in the stored tournament database yet "
                    "(external historical stadium chase records are unavailable)."
                )
        if wants_team_high:
            ht = records.get("highest_team_score")
            if ht:
                multi_parts.append(
                    f"Highest team score in stored tournament matches: {ht['team']} "
                    f"scored {ht['runs']}/{ht['wickets']} ({ht['overs']} ov) at {ht['venue']}."
                )
            else:
                multi_parts.append(
                    "Highest team score: no completed tournament match totals are stored yet."
                )
            # Also report current live team total so both contexts are clear.
            multi_parts.append(
                f"Current match innings: {inn['batting_team']} are "
                f"{inn['total_runs']}/{inn['wickets']} in {inn['overs']} overs."
            )
        if wants_standings:
            if standings:
                leader = standings[0]
                leader_txt = (
                    f"Points Table leader: {leader['name']} "
                    f"({leader['played']} P, {leader['won']} W, {leader['lost']} L, "
                    f"{leader['points']} pts, NRR {leader['nrr']:+.3f})."
                )
                if team_records:
                    t_txt = " | ".join(
                        f"{t['name']}: {t['played']}P {t['won']}W {t['lost']}L ({t['points']} pts, NRR {t['nrr']:+.3f})"
                        for t in team_records
                    )
                    multi_parts.append(f"{leader_txt} Current teams: {t_txt}.")
                else:
                    multi_parts.append(leader_txt)
            else:
                multi_parts.append("No tournament standings are recorded yet.")

        # Preserve exact short phrasing for single venue-only questions (matches existing evaluation tests).
        if (
            wants_ground
            and not wants_chase
            and not wants_team_high
            and not wants_standings
            and "ground" not in q
            and "info" not in q
        ):
            venue = context.get("venue") or "not recorded"
            return f"The match between {context['team_a']} and {context['team_b']} is hosted at {venue}."

        return " ".join(multi_parts)

    # Teams / matchup query
    if "which teams" in q or "who is playing" in q or "match between" in q:
        return (
            f"{context['team_a']} vs {context['team_b']} "
            f"({context['match_type']}, status: {context['status']})."
        )

    # Specific over runs query: e.g. "how many runs in over 2"
    over_match = re.search(r"\bover\s+(\d+)\b", q)
    if over_match:
        ov_num = over_match.group(1)
        if ov_num in over_totals:
            return f"Over {ov_num} of innings {inn['innings_number']} produced {over_totals[ov_num]} run(s) (including extras)."
        return f"Over {ov_num} has not been bowled yet in innings {inn['innings_number']}."

    # Specific player lookup by name
    for row in batting:
        if row["name"].lower() in q or any(
            part in q for part in row["name"].lower().split() if len(part) >= 4
        ):
            status_txt = f"out ({row['dismissal']})" if row["out"] else "not out"
            return (
                f"{row['name']} has scored {row['runs']} run(s) off {row['balls']} ball(s) "
                f"({row['fours']} fours, {row['sixes']} sixes, SR {row['strike_rate']:.1f}) — {status_txt}."
            )

    for row in bowling:
        if row["name"].lower() in q or any(
            part in q for part in row["name"].lower().split() if len(part) >= 4
        ):
            return (
                f"{row['name']} has bowled {row['overs']} overs, conceding {row['runs']} run(s) "
                f"with {row['wickets']} wicket(s) (economy {row['economy']:.2f})."
            )

    # Most wickets / bowler stats
    if "most wicket" in q or "top bowler" in q or "best bowler" in q:
        if not bowling:
            return "No deliveries have been bowled yet, so no bowling figures are available."
        top = max(bowling, key=lambda r: (r["wickets"], -r["runs"]))
        return (
            f"{top['name']} leads bowling figures with {top['wickets']} wicket(s) "
            f"for {top['runs']} run(s) in {top['overs']} overs (economy {top['economy']:.2f})."
        )

    # Top scorer / highest run getter
    if "top scorer" in q or "highest score" in q or "most run" in q:
        if not batting:
            return "No runs have been recorded yet."
        top = max(batting, key=lambda r: (r["runs"], -r["balls"]))
        return (
            f"{top['name']} is the top scorer with {top['runs']} run(s) off {top['balls']} ball(s) "
            f"(SR {top['strike_rate']:.1f})."
        )

    # Who is batting / bowling right now
    if "who is batting" in q or "current batter" in q or "on strike" in q:
        if last_ball:
            return f"{last_ball['batter']} faced the most recent delivery ({last_ball['over']})."
        return "No deliveries have been bowled yet, so no current batter is recorded."

    if "who is bowling" in q or "current bowler" in q:
        if last_ball:
            return f"{last_ball['bowler']} bowled the most recent delivery ({last_ball['over']})."
        return "No deliveries have been bowled yet, so no current bowler is recorded."

    # Last ball / recent delivery
    if "last ball" in q or "latest ball" in q or "recent ball" in q:
        if not last_ball:
            return "No deliveries have been bowled yet."
        return (
            f"Latest delivery (#{last_ball['seq']}, over {last_ball['over']}): "
            f"{last_ball['bowler']} to {last_ball['batter']} — {last_ball['delivery_type']} "
            f"({last_ball['total_runs']} total run(s))."
        )

    # Direct run rate
    if "run rate" in q or "crr" in q:
        return (
            f"Current run rate for {inn['batting_team']} is {inn['current_run_rate']:.2f} "
            f"({inn['total_runs']}/{inn['wickets']} in {inn['overs']} overs)."
        )

    # Direct wickets
    if "wicket" in q:
        return (
            f"{inn['wickets']} wicket(s) have fallen so far in innings {inn['innings_number']} "
            f"({inn['batting_team']} are {inn['total_runs']}/{inn['wickets']} in {inn['overs']} overs)."
        )

    # Direct overs
    if "over" in q:
        return (
            f"{inn['overs']} overs have been bowled in innings {inn['innings_number']} "
            f"({inn['legal_balls']} legal balls, {inn['total_runs']}/{inn['wickets']})."
        )

    # Direct score / runs
    if "score" in q or "how many run" in q or "total run" in q or "runs" in q:
        return (
            f"{inn['batting_team']} have scored {inn['total_runs']}/{inn['wickets']} "
            f"in {inn['overs']} overs (CRR {inn['current_run_rate']:.2f})."
        )

    # Safe honest fallback for ambiguous/unsupported queries
    return (
        f"Based on the verified match database, {inn['batting_team']} are "
        f"{inn['total_runs']}/{inn['wickets']} in {inn['overs']} overs "
        f"(CRR {inn['current_run_rate']:.2f}) against {inn['bowling_team']}. "
        "I do not have additional facts outside the recorded deliveries."
    )
