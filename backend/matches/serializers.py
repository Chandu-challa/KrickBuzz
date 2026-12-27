"""Serializers for Match listings, multi-innings summaries, result calculation, and simulator actions."""

from rest_framework import serializers

from matches.models import Innings, Match


def compute_match_result(match: Match, innings_list: list[Innings]) -> str:
    """Derive an honest result or live chase summary strictly from persisted Innings rows."""
    if len(innings_list) < 2:
        return ""

    # Use the latest pair of innings (handles endless demo rollover cleanly too).
    pair = innings_list[-2:]
    first, second = pair[0], pair[1]

    if first.is_completed and second.is_completed:
        if second.total_runs > first.total_runs:
            wkts_left = max(1, 10 - second.wickets)
            return f"{second.batting_team.name} won by {wkts_left} wicket{'s' if wkts_left != 1 else ''}"
        if first.total_runs > second.total_runs:
            margin = first.total_runs - second.total_runs
            return f"{first.batting_team.name} won by {margin} run{'s' if margin != 1 else ''}"
        return "Match tied"

    if first.is_completed and not second.is_completed:
        target = first.total_runs + 1
        runs_needed = target - second.total_runs
        balls_left = max(0, match.overs_limit * 6 - second.legal_balls)
        if runs_needed <= 0:
            wkts_left = max(1, 10 - second.wickets)
            return f"{second.batting_team.name} won by {wkts_left} wicket{'s' if wkts_left != 1 else ''}"
        return (
            f"Target {target} · {second.batting_team.short_name or second.batting_team.name} "
            f"need {runs_needed} off {balls_left} ball{'s' if balls_left != 1 else ''}"
        )

    return ""


class MatchTeamSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    short_name = serializers.CharField()
    country = serializers.CharField()
    logo_url = serializers.CharField()


class InningsSummarySerializer(serializers.ModelSerializer):
    batting_team = MatchTeamSerializer(read_only=True)
    bowling_team = MatchTeamSerializer(read_only=True)
    overs = serializers.CharField(source="overs_display", read_only=True)
    crr = serializers.FloatField(source="current_run_rate", read_only=True)
    display_innings = serializers.SerializerMethodField()

    class Meta:
        model = Innings
        fields = [
            "innings_number",
            "display_innings",
            "batting_team",
            "bowling_team",
            "total_runs",
            "wickets",
            "legal_balls",
            "overs",
            "crr",
            "is_completed",
        ]

    def get_display_innings(self, obj: Innings) -> int:
        # Derive 1st vs 2nd innings strictly from the active match pair
        # (never rely on odd/even parity, which inverts after off-phase demo rollovers).
        pair_map = self.context.get("display_innings_map") or {}
        if obj.innings_number in pair_map:
            return pair_map[obj.innings_number]
        return 1 if obj.innings_number % 2 == 1 else 2


class MatchSummarySerializer(serializers.ModelSerializer):
    team_a = MatchTeamSerializer(read_only=True)
    team_b = MatchTeamSerializer(read_only=True)
    current_innings = serializers.SerializerMethodField()
    innings_scores = serializers.SerializerMethodField()
    result_summary = serializers.SerializerMethodField()
    toss_summary = serializers.SerializerMethodField()
    series_match_number = serializers.SerializerMethodField()
    phase_label = serializers.SerializerMethodField()
    rrr = serializers.SerializerMethodField()

    class Meta:
        model = Match
        fields = [
            "id",
            "team_a",
            "team_b",
            "status",
            "match_type",
            "overs_limit",
            "venue",
            "start_time",
            "current_innings_number",
            "simulator_running",
            "current_innings",
            "innings_scores",
            "result_summary",
            "toss_summary",
            "series_match_number",
            "phase_label",
            "rrr",
        ]

    def _ordered_innings(self, obj: Match) -> list[Innings]:
        cached = getattr(obj, "_recent_innings", None)
        if cached is not None:
            return cached
        return sorted(obj.innings.all(), key=lambda i: i.innings_number)

    def _display_innings_map(self, obj: Match) -> dict[int, int]:
        innings_list = self._ordered_innings(obj)
        pair = innings_list[-2:] if len(innings_list) > 2 else innings_list
        return {inn.innings_number: idx + 1 for idx, inn in enumerate(pair)}

    def get_current_innings(self, obj: Match):
        inn = next(
            (i for i in self._ordered_innings(obj) if i.innings_number == obj.current_innings_number),
            None,
        )
        if not inn:
            return None
        return InningsSummarySerializer(
            inn, context={"display_innings_map": self._display_innings_map(obj)}
        ).data

    def get_innings_scores(self, obj: Match):
        innings_list = self._ordered_innings(obj)
        pair = innings_list[-2:] if len(innings_list) > 2 else innings_list
        return InningsSummarySerializer(
            pair,
            many=True,
            context={"display_innings_map": self._display_innings_map(obj)},
        ).data

    def get_result_summary(self, obj: Match) -> str:
        return compute_match_result(obj, self._ordered_innings(obj))

    def get_toss_summary(self, obj: Match) -> str:
        innings_list = self._ordered_innings(obj)
        if not innings_list:
            return ""
        # Use the 1st innings of the active match pair (handles continuous demo cleanly).
        first = innings_list[-2] if len(innings_list) >= 2 else innings_list[0]
        return f"{first.batting_team.name} elected to bat first (coin toss simulated)"

    def get_series_match_number(self, obj: Match) -> int:
        return ((max(1, obj.current_innings_number) - 1) // 2) + 1

    def get_phase_label(self, obj: Match) -> str:
        if obj.status == Match.Status.COMPLETED:
            return "RESULT"
        if obj.status == Match.Status.UPCOMING:
            return "UPCOMING"
        inn = next(
            (i for i in self._ordered_innings(obj) if i.innings_number == obj.current_innings_number),
            None,
        )
        if not inn:
            return "UPCOMING"
        over_num = (inn.legal_balls // 6) + 1
        if over_num <= 6:
            return "POWERPLAY"
        if over_num <= max(10, obj.overs_limit - 5):
            return "MIDDLE OVERS"
        return "DEATH OVERS"

    def get_rrr(self, obj: Match) -> float | None:
        innings_list = self._ordered_innings(obj)
        if len(innings_list) < 2:
            return None
        first, second = innings_list[-2], innings_list[-1]
        if not first.is_completed or second.is_completed:
            return None
        runs_needed = max(0, (first.total_runs + 1) - second.total_runs)
        balls_left = max(0, obj.overs_limit * 6 - second.legal_balls)
        if balls_left == 0 or runs_needed == 0:
            return 0.0
        return round((runs_needed * 6) / balls_left, 2)


class SimulateActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["start", "stop", "toggle", "step"],
        default="toggle",
    )
