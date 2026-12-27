# SECURITY_AUDIT_REPORT.md — KRIKBUZZ LIVE (Master Audit)

**Date:** 2026-12-27  
**Note:** No secret values, API keys, JWTs, or database URLs are printed anywhere in this report.

---

## 1. Security Controls Verified

| Control | Status | Evidence |
|---|---|---|
| Default-deny DRF permissions (`IsAuthenticated`) | **PASS** | `config/settings.py` sets `DEFAULT_PERMISSION_CLASSES = ["rest_framework.permissions.IsAuthenticated"]`; public endpoints explicitly opt in with `AllowAny`. |
| Server-side role escalation prevention | **PASS** | `SignupSerializer.create()` hardcodes `role=User.Role.FAN`, ignoring client-supplied role fields. |
| Server-side ADMIN authorization (`IsAdminRole`) | **PASS** | Live `GET /api/auth/admin-check` and `POST /api/matches/demo/simulate` return HTTP `401` unauthenticated; Django tests verify `403` for `FAN`. |
| Prediction user isolation | **PASS** | `GET /api/predictions/me` and `GET /api/matches/{id}/predictions/me` filter strictly by `user=request.user`; unauth returns `401`. Verified in Django test suite. |
| Password hashing & validation | **PASS** | `pbkdf2_sha256` + Django `AUTH_PASSWORD_VALIDATORS` enabled. |
| Production hardening when `DEBUG=False` | **PASS** | `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `HSTS=31536000`, `SECURE_CONTENT_TYPE_NOSNIFF`, `X_FRAME_OPTIONS="DENY"`. `manage.py check --deploy` previously reported `0` issues. |
| CORS allowlist (no wildcard `*`) | **PASS** | `CORS_ALLOWED_ORIGINS` strictly parsed from env; dev origins added only when `DEBUG=True`. |
| DB integrity & SQL injection protection | **PASS** | Parameterized Django ORM queries everywhere; `UNIQUE` & `CHECK` constraints on `Prediction`, `MilestonePrediction`, `Ball`, `Innings`, `Match`, `TeamPlayer`. |
| Prompt injection guard on AI endpoint | **PASS** | `is_prompt_injection()` short-circuits before LLM invocation; live unsupported question test returned grounded refusal with zero fabricated stats. |
| Chat rate limiting & XSS safety | **PASS** | `5 msgs / 10s` (`429`), moderation (`422` reject, never broadcast), React JSX escapes user text (no `dangerouslySetInnerHTML`). |
| Frontend secret exposure | **PASS** | All keys (`GEMINI_API_KEY`, `DATABASE_URL`, `REDIS_URL`, `CRICKET_API_KEY`) live solely in backend environment variables. |

---

## 2. Active Findings & Action Items

| Severity | Finding | Exact Evidence | Recommended Action |
|---|---|---|---|
| **P1** | **`GEMINI_API_KEY` rejected by Google API (`401 UNAUTHENTICATED`)** | Observed during local Django test run: `ACCESS_TOKEN_TYPE_UNSUPPORTED` (`API key not valid. Please pass a valid API key.`). Live prod also serves `source="grounded_fallback"`. | Replace `GEMINI_API_KEY` in `backend/.env` and Railway with a valid **Google AI Studio** API key (starts with `AIza...`, not an OAuth token/service-account JSON). Verify `source="gemini"` on `/api/matches/demo/ask` afterward. |
| **P2** | **Production `seed_demo_match` & migration pending** | Local migration `predictions.0003` and 20-over past match seeding are verified locally, not yet deployed to Railway/Neon. | Push code, let Railway run `migrate`, then run `python manage.py seed_demo_match` once against production. |
| **P2** | **Demo simulator cadence ~5s vs 3s target** | Live 10s probe observed `2` deliveries (`seq=25955 -> 25957`). | Check Railway Simulator worker `--interval` argument (`--interval=2.0` or `2.5`) and confirm latency. |
| **P3** | **Self-service password reset not implemented** | `LoginForm` notes reset is disabled in demo build. | Expected for assessment scope; document clearly. |
