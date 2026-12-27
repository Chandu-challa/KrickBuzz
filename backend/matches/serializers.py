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

    class Meta:
        model = Innings
        fields = [
            "innings_number",
            "batting_team",
            "bowling_team",
            "total_runs",
            "wickets",
            "legal_balls",
            "overs",
            "crr",
            "is_completed",
        ]


class MatchSummarySerializer(serializers.ModelSerializer):
    team_a = MatchTeamSerializer(read_only=True)
    team_b = MatchTeamSerializer(read_only=True)
    current_innings = serializers.SerializerMethodField()
    innings_scores = serializers.SerializerMethodField()
    result_summary = serializers.SerializerMethodField()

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
        ]

    def _ordered_innings(self, obj: Match) -> list[Innings]:
        cached = getattr(obj, "_recent_innings", None)
        if cached is not None:
            return cached
        return sorted(obj.innings.all(), key=lambda i: i.innings_number)

    def get_current_innings(self, obj: Match):
        inn = next(
            (i for i in self._ordered_innings(obj) if i.innings_number == obj.current_innings_number),
            None,
        )
        return InningsSummarySerializer(inn).data if inn else None

    def get_innings_scores(self, obj: Match):
        innings_list = self._ordered_innings(obj)
        return InningsSummarySerializer(innings_list[-2:] if len(innings_list) > 2 else innings_list, many=True).data

    def get_result_summary(self, obj: Match) -> str:
        return compute_match_result(obj, self._ordered_innings(obj))


class SimulateActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["start", "stop", "toggle", "step"],
        default="toggle",
    )
