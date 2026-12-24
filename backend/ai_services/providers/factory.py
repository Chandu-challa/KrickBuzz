"""Factory returning the configured AI provider (or None when running without keys)."""

from django.conf import settings

from ai_services.providers.base import AIProvider
from ai_services.providers.gemini import GeminiProvider


def get_ai_provider() -> AIProvider | None:
    if settings.GEMINI_API_KEY:
        return GeminiProvider()
    return None
