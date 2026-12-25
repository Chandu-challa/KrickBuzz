"""Google Gemini provider using the official google-genai SDK."""

import logging

from django.conf import settings

from ai_services.providers.base import AIProvider, AIUnavailableError

logger = logging.getLogger(__name__)


class GeminiProvider(AIProvider):
    name = "gemini"

    def __init__(self, api_key: str | None = None, model: str | None = None):
        raw_key = api_key if api_key is not None else settings.GEMINI_API_KEY
        raw_model = model if model is not None else settings.GEMINI_MODEL
        self.api_key = raw_key.strip().strip('"').strip("'").strip()
        self.model = raw_model.strip().strip('"').strip("'").strip() or "gemini-2.5-flash"

    def generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_output_tokens: int = 300,
    ) -> str:
        if not self.api_key:
            raise AIUnavailableError("GEMINI_API_KEY is not configured.")

        try:
            from google import genai
            from google.genai import types

            client = genai.Client(
                api_key=self.api_key,
                http_options=types.HttpOptions(timeout=12000),
            )
            config_kwargs: dict = {
                "system_instruction": system_prompt,
                "temperature": temperature,
                "max_output_tokens": max_output_tokens,
            }
            # Disable hidden thinking tokens on gemini-2.5-* so short budgets
            # (commentary/moderation/Q&A) never come back empty or slow.
            if self.model.startswith("gemini-2.5"):
                config_kwargs["thinking_config"] = types.ThinkingConfig(
                    thinking_budget=0
                )

            response = client.models.generate_content(
                model=self.model,
                contents=user_prompt,
                config=types.GenerateContentConfig(**config_kwargs),
            )
            text = (getattr(response, "text", None) or "").strip()
            if not text:
                logger.warning(
                    "Gemini returned empty text (model=%s, finish_reason=%s)",
                    self.model,
                    getattr(
                        (getattr(response, "candidates", None) or [None])[0],
                        "finish_reason",
                        "unknown",
                    ),
                )
                raise AIUnavailableError("Gemini returned an empty response.")
            return text
        except AIUnavailableError:
            raise
        except Exception as exc:
            # Never leak API keys or raw credentials in logs or client errors.
            logger.warning("Gemini provider call failed (%s): %s", type(exc).__name__, exc)
            raise AIUnavailableError("Gemini provider is temporarily unavailable.") from exc
