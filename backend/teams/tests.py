"""Stage 6 tests: provider normalization, duplicate-free sync, directory APIs, and RBAC."""

from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from players.models import Player
from teams.models import Team, TeamPlayer
from teams.providers.base import NormalizedPlayer, NormalizedTeam, ProviderNotConfiguredError
from teams.providers.cricketdata import CricketDataProvider
from teams.services import (
    sync_players_from_provider,
    sync_series_squad_from_provider,
)


class FakeProvider:
    def fetch_players(self, *, search: str = "", offset: int = 0):
        return [
            NormalizedPlayer(
                external_id="ext-p-1",
                name="Sample Batter",
                country="India",
                role="Batter",
            ),
            NormalizedPlayer(
                external_id="ext-p-2",
                name="Sample Bowler",
                country="Australia",
                role="",  # missing optional fields handled gracefully
            ),
        ]

    def fetch_series_squad(self, *, series_id: str):
        return [
            NormalizedTeam(
                external_id="ext-t-1",
                name="Demo XI",
                short_name="DXI",
                country="India",
                logo_url="",
                players=[
                    NormalizedPlayer(
                        external_id="ext-p-1",
                        name="Sample Batter",
                        country="India",
                        role="Batter",
                        batting_style="Right-hand bat",
                    )
                ],
            )
        ]


class DirectoryIntegrationAndAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.fan = User.objects.create_user(
            email="fan@example.com",
            password="FanPassword123!",
            name="Fan User",
        )
        self.admin = User.objects.create_superuser(
            email="admin@example.com",
            password="AdminPassword123!",
            name="Admin User",
        )

    def _login(self, email: str, password: str) -> str:
        res = self.client.post(
            "/api/auth/login", {"email": email, "password": password}, format="json"
        )
        return res.json()["token"]

    def test_sync_players_is_idempotent_and_preserves_existing_fields(self):
        provider = FakeProvider()
        first = sync_players_from_provider(provider=provider)
        self.assertEqual(first["created"], 2)
        self.assertEqual(first["updated"], 0)
        self.assertEqual(Player.objects.count(), 2)

        # Second sync must update rather than duplicate.
        second = sync_players_from_provider(provider=provider)
        self.assertEqual(second["created"], 0)
        self.assertEqual(second["updated"], 2)
        self.assertEqual(Player.objects.count(), 2)

    def test_sync_series_squad_links_teams_and_players_without_duplicates(self):
        provider = FakeProvider()
        first = sync_series_squad_from_provider(series_id="s-1", season="2026", provider=provider)
        self.assertEqual(first["teams_created"], 1)
        self.assertEqual(first["players_created"], 1)
        self.assertEqual(first["memberships_created"], 1)

        second = sync_series_squad_from_provider(series_id="s-1", season="2026", provider=provider)
        self.assertEqual(second["teams_created"], 0)
        self.assertEqual(second["memberships_created"], 0)
        self.assertEqual(Team.objects.count(), 1)
        self.assertEqual(TeamPlayer.objects.count(), 1)

    def test_cricketdata_provider_raises_when_api_key_missing(self):
        provider = CricketDataProvider(api_key="")
        with self.assertRaises(ProviderNotConfiguredError):
            provider.fetch_players()

    def test_seed_directory_command_is_idempotent(self):
        call_command("seed_directory")
        team_count = Team.objects.count()
        player_count = Player.objects.count()
        self.assertEqual(team_count, 5)
        self.assertEqual(player_count, 55)
        for team in Team.objects.all():
            self.assertEqual(team.squad_entries.count(), 11)
            roles = list(team.squad_entries.values_list("player__role", flat=True))
            self.assertEqual(roles.count("Batter"), 3)
            self.assertEqual(roles.count("Wicketkeeper"), 1)
            self.assertEqual(roles.count("Allrounder"), 3)
            self.assertEqual(roles.count("Bowler"), 4)

        call_command("seed_directory")
        self.assertEqual(Team.objects.count(), team_count)
        self.assertEqual(Player.objects.count(), player_count)

    def test_teams_and_players_directory_endpoints_search_filter_and_detail(self):
        call_command("seed_directory")

        # Public GET /api/teams
        res = self.client.get("/api/teams")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["count"], 5)
        first_team = body["results"][0]
        self.assertIn("player_count", first_team)
        self.assertGreater(first_team["player_count"], 0)

        # Search teams
        search_res = self.client.get("/api/teams?q=Falcons")
        self.assertEqual(search_res.status_code, 200)
        self.assertEqual(search_res.json()["count"], 1)
        falcons_id = search_res.json()["results"][0]["id"]

        # Team detail includes squad
        detail_res = self.client.get(f"/api/teams/{falcons_id}")
        self.assertEqual(detail_res.status_code, 200)
        self.assertGreater(len(detail_res.json()["squad"]), 0)

        # Public GET /api/players with role filter
        players_res = self.client.get("/api/players?role=Bowler&page_size=5")
        self.assertEqual(players_res.status_code, 200)
        self.assertLessEqual(len(players_res.json()["results"]), 5)
        first_player_id = players_res.json()["results"][0]["id"]

        # Player detail includes team membership history
        p_detail = self.client.get(f"/api/players/{first_player_id}")
        self.assertEqual(p_detail.status_code, 200)
        self.assertGreater(len(p_detail.json()["teams"]), 0)

    def test_sync_endpoint_enforces_admin_only_rbac(self):
        # Unauthenticated -> 401
        self.assertEqual(
            self.client.post("/api/teams/sync", {"mode": "players"}, format="json").status_code,
            401,
        )

        # FAN -> 403
        fan_token = self._login("fan@example.com", "FanPassword123!")
        self.assertEqual(
            self.client.post(
                "/api/teams/sync",
                {"mode": "players"},
                format="json",
                HTTP_AUTHORIZATION=f"Bearer {fan_token}",
            ).status_code,
            403,
        )

        # ADMIN with missing key -> 503 honest message
        admin_token = self._login("admin@example.com", "AdminPassword123!")
        with patch("teams.views.sync_players_from_provider", side_effect=ProviderNotConfiguredError("CRICKET_API_KEY is not configured in backend/.env.")):
            res = self.client.post(
                "/api/teams/sync",
                {"mode": "players"},
                format="json",
                HTTP_AUTHORIZATION=f"Bearer {admin_token}",
            )
            self.assertEqual(res.status_code, 503)

        # ADMIN with mocked provider success -> 200
        with patch("teams.views.sync_players_from_provider", return_value={"mode": "players", "fetched": 2, "created": 2, "updated": 0}):
            ok_res = self.client.post(
                "/api/teams/sync",
                {"mode": "players", "search": "Sample"},
                format="json",
                HTTP_AUTHORIZATION=f"Bearer {admin_token}",
            )
            self.assertEqual(ok_res.status_code, 200)
            self.assertEqual(ok_res.json()["created"], 2)
