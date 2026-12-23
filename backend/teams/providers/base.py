"""Abstract provider interface for external cricket directory integrations."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field


class ProviderError(Exception):
    """Raised when an external cricket data provider fails or returns invalid data."""


class ProviderNotConfiguredError(ProviderError):
    """Raised when the required provider API key is missing from backend env."""


@dataclass(frozen=True)
class NormalizedPlayer:
    external_id: str
    name: str
    country: str = ""
    role: str = ""
    batting_style: str = ""
    bowling_style: str = ""
    image_url: str = ""


@dataclass(frozen=True)
class NormalizedTeam:
    external_id: str
    name: str
    short_name: str = ""
    country: str = ""
    logo_url: str = ""
    players: list[NormalizedPlayer] = field(default_factory=list)


class CricketDirectoryProvider(ABC):
    """Swap external cricket API providers by implementing this interface."""

    @abstractmethod
    def fetch_players(self, *, search: str = "", offset: int = 0) -> list[NormalizedPlayer]:
        """Fetch normalized player summaries from the provider."""

    @abstractmethod
    def fetch_series_squad(self, *, series_id: str) -> list[NormalizedTeam]:
        """Fetch normalized teams and squad rosters for a given series."""
