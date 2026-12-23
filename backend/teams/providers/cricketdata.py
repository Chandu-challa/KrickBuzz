"""
CricketData.org (CricAPI v1) directory provider.

Verified free-tier notes (cricketdata.org, 2026):
- Base URL: https://api.cricapi.com/v1
- Free tier: 100 hits/day (paginated 25 records per page via offset).
- Endpoints used ONLY by admin sync (never per user browse request):
    GET /v1/players?apikey=...&offset=...&search=...
    GET /v1/series_squad?apikey=...&id=...
"""

import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings

from teams.providers.base import (
    CricketDirectoryProvider,
    NormalizedPlayer,
    NormalizedTeam,
    ProviderError,
    ProviderNotConfiguredError,
)

BASE_URL = "https://api.cricapi.com/v1"


def _safe_str(value) -> str:
    return value.strip() if isinstance(value, str) else ""


class CricketDataProvider(CricketDirectoryProvider):
    def __init__(self, api_key: str | None = None, timeout: int = 10):
        self.api_key = (api_key if api_key is not None else settings.CRICKET_API_KEY).strip()
        self.timeout = timeout

    def _get(self, path: str, params: dict) -> dict:
        if not self.api_key:
            raise ProviderNotConfiguredError(
                "CRICKET_API_KEY is not configured in backend/.env."
            )

        query = urllib.parse.urlencode({"apikey": self.api_key, **params})
        url = f"{BASE_URL}/{path.lstrip('/')}?{query}"
        req = urllib.request.Request(url, headers={"Accept": "application/json"})

        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise ProviderError(f"Provider returned HTTP {exc.code}.") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            raise ProviderError("Could not reach cricketdata.org provider.") from exc
        except json.JSONDecodeError as exc:
            raise ProviderError("Provider returned invalid JSON.") from exc

        if not isinstance(payload, dict) or payload.get("status") != "success":
            reason = payload.get("reason") if isinstance(payload, dict) else "unknown error"
            raise ProviderError(f"Provider request failed: {reason}")

        return payload

    @staticmethod
    def _normalize_player(raw: dict) -> NormalizedPlayer | None:
        if not isinstance(raw, dict):
            return None
        external_id = _safe_str(raw.get("id"))
        name = _safe_str(raw.get("name"))
        if not external_id or not name:
            return None
        return NormalizedPlayer(
            external_id=external_id,
            name=name,
            country=_safe_str(raw.get("country")),
            role=_safe_str(raw.get("role")),
            batting_style=_safe_str(raw.get("battingStyle")),
            bowling_style=_safe_str(raw.get("bowlingStyle")),
            image_url=_safe_str(raw.get("playerImg")),
        )

    def fetch_players(self, *, search: str = "", offset: int = 0) -> list[NormalizedPlayer]:
        params: dict = {"offset": max(0, int(offset))}
        if search.strip():
            params["search"] = search.strip()

        payload = self._get("players", params)
        raw_items = payload.get("data") or []
        if not isinstance(raw_items, list):
            raise ProviderError("Unexpected provider response shape for players.")

        players: list[NormalizedPlayer] = []
        for item in raw_items:
            normalized = self._normalize_player(item)
            if normalized:
                players.append(normalized)
        return players

    def fetch_series_squad(self, *, series_id: str) -> list[NormalizedTeam]:
        if not series_id.strip():
            raise ProviderError("series_id is required to fetch squads.")

        payload = self._get("series_squad", {"id": series_id.strip()})
        raw_teams = payload.get("data") or []
        if not isinstance(raw_teams, list):
            raise ProviderError("Unexpected provider response shape for series_squad.")

        teams: list[NormalizedTeam] = []
        for raw_team in raw_teams:
            if not isinstance(raw_team, dict):
                continue
            name = _safe_str(raw_team.get("teamName") or raw_team.get("name"))
            if not name:
                continue
            short_name = _safe_str(raw_team.get("shortname"))
            ext_id = _safe_str(raw_team.get("id")) or f"cd-{series_id}-{short_name or name}".lower().replace(" ", "-")
            raw_players = raw_team.get("players") or []
            players = [
                p
                for item in (raw_players if isinstance(raw_players, list) else [])
                if (p := self._normalize_player(item)) is not None
            ]
            teams.append(
                NormalizedTeam(
                    external_id=ext_id,
                    name=name,
                    short_name=short_name,
                    country=_safe_str(raw_team.get("country")),
                    logo_url=_safe_str(raw_team.get("img")),
                    players=players,
                )
            )
        return teams
