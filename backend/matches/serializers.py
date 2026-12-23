"""Serializers for Match listings, scoreboard details, and simulator actions."""

from rest_framework import serializers

from matches.models import Innings, Match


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
        ]

    def get_current_innings(self, obj: Match):
        inn = next(
            (i for i in obj.innings.all() if i.innings_number == obj.current_innings_number),
            None,
        )
        return InningsSummarySerializer(inn).data if inn else None


class SimulateActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["start", "stop", "toggle", "step"],
        default="toggle",
    )
