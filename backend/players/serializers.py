"""Serializers for player directory listings and detailed profiles."""

from rest_framework import serializers

from players.models import Player


class PlayerSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Player
        fields = [
            "id",
            "external_id",
            "name",
            "image_url",
            "country",
            "role",
            "batting_style",
            "bowling_style",
        ]


class PlayerTeamMembershipSerializer(serializers.Serializer):
    team_id = serializers.IntegerField(source="team.id")
    team_name = serializers.CharField(source="team.name")
    team_short_name = serializers.CharField(source="team.short_name")
    team_logo_url = serializers.CharField(source="team.logo_url")
    season = serializers.CharField()
    squad_label = serializers.CharField()


class PlayerDetailSerializer(PlayerSummarySerializer):
    teams = PlayerTeamMembershipSerializer(source="team_entries", many=True, read_only=True)

    class Meta(PlayerSummarySerializer.Meta):
        fields = PlayerSummarySerializer.Meta.fields + ["last_synced_at", "teams"]
