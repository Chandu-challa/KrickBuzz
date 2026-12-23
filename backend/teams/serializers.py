"""Serializers for team listings, squad details, and admin sync requests."""

from rest_framework import serializers

from players.serializers import PlayerSummarySerializer
from teams.models import Team, TeamPlayer


class TeamListSerializer(serializers.ModelSerializer):
    player_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Team
        fields = [
            "id",
            "external_id",
            "name",
            "short_name",
            "country",
            "logo_url",
            "player_count",
            "last_synced_at",
        ]


class SquadMemberSerializer(serializers.ModelSerializer):
    player = PlayerSummarySerializer(read_only=True)

    class Meta:
        model = TeamPlayer
        fields = ["season", "squad_label", "player"]


class TeamDetailSerializer(TeamListSerializer):
    squad = SquadMemberSerializer(source="squad_entries", many=True, read_only=True)

    class Meta(TeamListSerializer.Meta):
        fields = TeamListSerializer.Meta.fields + ["squad"]


class DirectorySyncSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=["players", "series_squad"], default="players")
    search = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    offset = serializers.IntegerField(min_value=0, required=False, default=0)
    series_id = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    season = serializers.CharField(max_length=32, required=False, default="2026")
