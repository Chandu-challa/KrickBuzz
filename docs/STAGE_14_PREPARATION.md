# Stage 14 Preparation Guide — KRIKBUZZ LIVE
## Testing, Security, Accessibility & Performance Benchmarks

---

## 1. What We Verified in Stage 14

1. **Full Automated Test Suite:** `64 / 64` Django tests passing (`core`, `matches`, `accounts`, `teams`, `realtime`, `predictions`, `chat`, `ai_services`), `makemigrations --check` clean, `manage.py check` clean.
2. **Production Security Audit:** `manage.py check --deploy` with `DJANGO_DEBUG=False` returned **`0 issues (0 silenced)`**; `git ls-files` confirmed zero tracked secrets/DB files/Task.txt; frontend scan confirmed zero secret env values exposed to browser bundles.
3. **Frontend Build & Accessibility:** `npm run lint` (`0` errors, `0` warnings), `tsc --noEmit` (passed), `next build` (`13/13` routes green), global `<MotionConfig reducedMotion="user">`, `useReducedMotion()`, ARIA labels, live regions, and tab semantics audited.
4. **Real Controlled Load Benchmarks (`backend/scripts/perf_benchmark.mjs`):**
   - `1,592` consecutive persisted balls with **`0` gaps & `0` duplicates**.
   - **10 clients:** `10/10` open, `50/50` live balls (`0%` loss, `0` dupes, `38.0ms` avg spread).
   - **50 clients:** `50/50` open, `250/250` live balls (`0%` loss, `0` dupes, `362.7ms` avg spread).
   - **100 clients:** `82/100` open (`18` handshake errors from local SQLite + DB watcher saturation), **`410/410` (`100%`)** delivered on open sockets with **`0` dupes** and `528.2ms` avg spread.
   - **Disconnect & Reconnect Replay:** `4/4` missed balls (`1611..1614`) replayed contiguously in exact ascending order with `0` duplicates.
5. **Documentation Completed:** `PERFORMANCE_TEST_REPORT.md`, `GEMINI_IMAGE_PROMPTS.md`, updated `README.md`, and `DEVELOPMENT_PROGRESS.md`.

---

## 2. Mandatory Assessment Walkthrough Question 3

> **Question 3: What breaks first at 100,000 connected fans?**

**Key Talking Points (grounded in real benchmark evidence!):**
1. **First bottleneck:** Single-process WebSocket fan-out + database connection contention. Even on our laptop at 100 simultaneous connects *without Redis*, 18 handshakes failed because each socket polled SQLite (`0.45s` fallback watcher). At 100k fans, OS file descriptors, event-loop memory (~1–3 GB/node), and DB polling (`~220k SELECT/s`) fail immediately without Redis Pub/Sub.
2. **Second bottleneck:** Reconnect "thundering herd" on `GET /api/matches/demo` and `/balls?since=...` plus recalculating innings stats from all `Ball` rows (`106ms` avg at `1,592` balls).
3. **Third bottleneck:** Single free-tier Redis broker limits and uncached duplicate Ask Match LLM calls.
4. **Fixes:** Managed Redis Pub/Sub (or dedicated WS gateway like Centrifugo/Ably) → horizontal ASGI replicas behind a load balancer → pre-aggregated innings snapshot + CDN/Redis micro-caching → jittered exponential backoff (already built in `useMatchSocket`) → queued/cached AI calls.

---

## 3. Top 5 Interview Questions & Model Answers

1. **Why did 18 out of 100 clients fail to connect in your local test, and why didn't you hide it?**
   - *Answer:* Honest benchmarking reveals real architectural bottlenecks. Locally we ran without Redis, so our multi-process fallback DB watcher polled single-file SQLite inside one `runserver` process. The 82 clients that opened received 100% of balls (`410/410`, `0` dupes), proving delivery logic is solid; the 18 handshake errors proved why production requires PostgreSQL + Redis Pub/Sub (`RedisPubSubChannelLayer`).

2. **How do you prevent secret leaks between Django and Next.js?**
   - *Answer:* Next.js only bundles variables prefixed `NEXT_PUBLIC_*` (`apiUrl`, `wsUrl`). Secrets (`DJANGO_SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`, `CRICKET_API_KEY`) live strictly in `backend/.env` (excluded via `.gitignore`), and every external/AI/admin call is proxied through Django REST endpoints.

3. **How do you verify a Django backend is production-hardened before deploying?**
   - *Answer:* We run `manage.py check --deploy` with `DJANGO_DEBUG=False` and production env variables. That enforces `SECURE_SSL_REDIRECT`, `SECURE_HSTS_SECONDS`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SECURE_CONTENT_TYPE_NOSNIFF`, `X_FRAME_OPTIONS = "DENY"`, explicit `CORS_ALLOWED_ORIGINS` (no wildcard), and fail-fast `ImproperlyConfigured` if secrets or `DATABASE_URL` are missing.

4. **How does `useMatchSocket` protect the backend when 10,000 clients lose internet briefly?**
   - *Answer:* It uses exponential backoff (`500ms → 1s → 2s → 4s → 10s` cap) **plus random jitter (`0–400ms`)** so reconnections smear across time instead of slamming `/ws` in a single spike, plus a `gapInFlight` guard preventing overlapping REST catch-up calls.

5. **What is one concrete performance optimization you would apply to `GET /api/matches/demo` next?**
   - *Answer:* Right now `compute_innings_stats()` scans all persisted `Ball` rows for an innings (`~106ms` avg at `1,592` balls). Caching or storing materialized per-innings batting/bowling JSON updated atomically inside `record_delivery()` makes reads O(1) (`<15ms`) even at 50,000 deliveries.
