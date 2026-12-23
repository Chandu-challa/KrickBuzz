"""Idempotent directory synchronization service (external provider -> PostgreSQL)."""

from django.db import transaction
from django.utils import timezone

from players.models import Player
from teams.models import Team, TeamPlayer
from teams.providers.base import (
    CricketDirectoryProvider,
    NormalizedPlayer,
    NormalizedTeam,
)
from teams.providers.cricketdata import CricketDataProvider


def _upsert_player(data: NormalizedPlayer, now) -> tuple[Player, bool]:
    defaults: dict = {
        "name": data.name,
        "last_synced_at": now,
    }
    # Preserve existing non-empty fields if a provider response omits optional values.
    if data.country:
        defaults["country"] = data.country
    if data.role:
        defaults["role"] = data.role
    if data.batting_style:
        defaults["batting_style"] = data.batting_style
    if data.bowling_style:
        defaults["bowling_style"] = data.bowling_style
    if data.image_url:
        defaults["image_url"] = data.image_url

    return Player.objects.update_or_create(
        external_id=data.external_id,
        defaults=defaults,
    )


def _upsert_team(data: NormalizedTeam, now) -> tuple[Team, bool]:
    defaults: dict = {
        "name": data.name,
        "last_synced_at": now,
    }
    if data.short_name:
        defaults["short_name"] = data.short_name
    if data.country:
        defaults["country"] = data.country
    if data.logo_url:
        defaults["logo_url"] = data.logo_url

    return Team.objects.update_or_create(
        external_id=data.external_id,
        defaults=defaults,
    )


@transaction.atomic
def sync_players_from_provider(
    *,
    provider: CricketDirectoryProvider | None = None,
    search: str = "",
    offset: int = 0,
) -> dict:
    """Fetch players from external provider and upsert into PostgreSQL without duplicates."""
    client = provider or CricketDataProvider()
    players = client.fetch_players(search=search, offset=offset)
    now = timezone.now()

    created = 0
    updated = 0
    for player_data in players:
        _, was_created = _upsert_player(player_data, now)
        if was_created:
            created += 1
        else:
            updated += 1

    return {
        "mode": "players",
        "fetched": len(players),
        "created": created,
        "updated": updated,
    }


@transaction.atomic
def sync_series_squad_from_provider(
    *,
    series_id: str,
    season: str = "2026",
    provider: CricketDirectoryProvider | None = None,
) -> dict:
    """Fetch teams & squads for a series and upsert teams, players, and memberships."""
    client = provider or CricketDataProvider()
    teams = client.fetch_series_squad(series_id=series_id)
    now = timezone.now()

    teams_created = 0
    teams_updated = 0
    players_created = 0
    players_updated = 0
    memberships_created = 0

    for team_data in teams:
        team, team_was_created = _upsert_team(team_data, now)
        if team_was_created:
            teams_created += 1
        else:
            teams_updated += 1

        for player_data in team_data.players:
            player, player_was_created = _upsert_player(player_data, now)
            if player_was_created:
                players_created += 1
            else:
                players_updated += 1

            _, rel_created = TeamPlayer.objects.get_or_create(
                team=team,
                player=player,
                season=season,
                defaults={"squad_label": f"{team.name} {season}"},
            )
            if rel_created:
                memberships_created += 1

    return {
        "mode": "series_squad",
        "series_id": series_id,
        "season": season,
        "teams_created": teams_created,
        "teams_updated": teams_updated,
        "players_created": players_created,
        "players_updated": players_updated,
        "memberships_created": memberships_created,
    }
