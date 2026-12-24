"""Swappable LLM provider abstraction for KRIKBUZZ LIVE."""

from abc import ABC, abstractmethod


class AIUnavailableError(Exception):
    """Raised when the LLM provider is unconfigured, times out, or fails."""


class AIProvider(ABC):
    name: str = "unknown"

    @abstractmethod
    def generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_output_tokens: int = 220,
    ) -> str:
        """Generate grounded text from system + user instructions."""
