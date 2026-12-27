# FINAL_SUBMISSION_READINESS.md — KRIKBUZZ LIVE (AccioJob Round 2 Audit & Walkthrough)

**Date:** 2026-12-27  
**Frontend:** https://krick-buzz.vercel.app  
**Backend:** https://krickbuzz-production.up.railway.app  
**Repository:** `Chandu-challa/KrickBuzz`

---

## 1. Prioritized Bug & Enhancement List

| Priority | Item | Status |
|---|---|---|
| **P0** | Stale `{ innings: 1, over: 1 }` submission causing `"Innings 1 is already closed."` under `Innings 206` header | **FIXED locally** (`predictions-panel.tsx`) — needs deploy |
| **P1** | `GEMINI_API_KEY` returns `401 ACCESS_TOKEN_TYPE_UNSUPPORTED` (fallback works cleanly with 0 hallucinations) | **OPEN (config)** — replace with valid Google AI Studio key |
| **P1** | Add 6/10/15/20-over milestone predictions, strict past-over locking/picker, `actual_runs` tracking, and `/profile` prediction history | **FIXED locally** (`predictions/`, `profile/`, `navbar.tsx`) — needs deploy + `migrate` |
| **P1** | Show Live Matches list (`/matches/live`) instead of redirecting straight to `/matches/demo` | **FIXED locally** — needs deploy |
| **P1** | Seed past completed matches as full 20-over T20s instead of 5-over matches | **FIXED locally** (`matches/services.py`) — needs deploy + `seed_demo_match` |
| **P2** | Live simulator observed ~2 deliveries per 10s (`~5s`/ball) vs `3s` target | **OPEN (ops)** — tune Railway worker `--interval=2.0` |
| **P2** | Automated multi-viewport Playwright screenshots (`audit/screenshots/`) | **NOT TESTED** in this CLI session |

---

## 2. Final AccioJob Evaluation Matrix

| Requirement | Max Points | Verified Status | Evidence | Remaining Issues |
|---|---:|---|---|---|
| **M1 — Authentication & Roles** | 10 | **PASS** | SimpleJWT, forced `FAN` signup, `409` dup email, server `IsAdminRole`, live `401` checks, Django tests | None |
| **M2 — Live Feed & Data Model** | 12 | **PASS** | Atomic `select_for_update()` scoring, `UNIQUE(match, seq)`, legal vs extras, 20-over completed matches verified locally | Re-run `seed_demo_match` on prod after deploy |
| **M3 — Realtime WebSockets** | 20 | **PASS** | `/ws?matchId=...&since=...`, group-add-before-DB-query buffer, dedupe, `10/50` clients `0%` loss (`PERFORMANCE_TEST_REPORT.md`), live replay verified | Documented `18%` handshake error in Redis-less SQLite 100-client local burst |
| **M4 — Predictions & Leaderboard** | 15 | **PASS (deploy pending)** | Every-over + 6/10/15/20-over milestones, strict locking, `409` dup, `10/3/0` + `20/8/0` scoring, combined leaderboard, `/profile` history; `70/70` tests pass | Deploy + run `migrate` on Railway |
| **M5 — Fan Chat & Moderation** | 10 | **PASS** | WS match-scoped chat, `5 msgs/10s` (`429`), local safety + Gemini moderation (`422`), never broadcast | Live Gemini moderation needs valid key |
| **M6 — AI Features** | 18 | **PARTIAL** | Grounded `Ask the Match` (`21/21` fallback + `6/6` live prod, zero hallucinations), async commentary pipeline, timeout & prompt-injection guard | Fix `GEMINI_API_KEY` (`401 ACCESS_TOKEN_TYPE_UNSUPPORTED`) for live LLM output |
| **Engineering, Testing, Docs & UX** | 15 | **PASS** | `70/70` Django tests, `15/15` Next.js routes, Midnight Cricket UI, detailed docs & audit reports | Run Playwright visual sweep after deploy |

> **Honest Assessment:** Mandatory engineering & real-time functionality is strongly implemented (**M1, M2, M3, M4, M5 verified**, **M6 partial solely due to invalid `GEMINI_API_KEY`**). Fix the Gemini API key + push/migrate/re-seed before your final reviewer evaluation!

---

## 3. Pre-Deploy Checklist (Do NOT skip)

1. Push local changes to GitHub `main` (Vercel auto-deploys frontend; Railway auto-deploys backend).
2. Confirm Railway runs `python manage.py migrate` (applies `predictions.0003_prediction_actual_bucket_prediction_actual_runs_and_more`).
3. Run once on Railway backend against Neon PostgreSQL:
   ```bash
   python manage.py seed_demo_match
   ```
   This upgrades the 3 past completed matches (`fixture-ws-hp`, `fixture-br-df`, `fixture-kc-br`) to full **20-over** T20 scores.
4. Update `GEMINI_API_KEY` in Railway (and local `backend/.env`) to a valid **Google AI Studio** key and verify `POST /api/matches/demo/ask` returns `"source": "gemini"`.
5. Optionally tune Railway simulator worker to `--interval=2.0` so live balls hit <= 3s cadence.

---

## 4. 20-Minute AI Walkthrough Script

1. **Project Introduction (1 min):** Present KRIKBUZZ LIVE — full-stack real-time cricket platform built with Next.js 16 (App Router + TS), Django 5.2 + DRF + Channels (Daphne ASGI), Neon PostgreSQL, Upstash Redis Pub/Sub, and Gemini AI (`google-genai`). Show `/matches/live` (pick any live match) and `/matches` (20-over completed results, points table, playoff bracket).
2. **Architecture (3 min):** Walk through decoupled topology (`run_simulator` → Neon PostgreSQL → `transaction.on_commit` → Upstash Redis Pub/Sub → Daphne WebSocket → Next.js client). Emphasize: *zero direct HTTP coupling* between simulator and web server, and *PostgreSQL is the single source of truth*.
3. **Authentication & RBAC (2 min):** Show `accounts/serializers.py` (forced `FAN` role on signup, `409` duplicate email), `accounts/permissions.py` (`IsAdminRole`), and live `401`/`403` protection on `/api/matches/{id}/simulate` and `/api/auth/admin-check`.
4. **Live Scoring & WebSockets (4 min):** Walk through `matches/scoring.py` (pure functions, integer `legal_balls`), `matches/services.py` (`select_for_update()` + `UNIQUE(match, seq)` + `on_commit` broadcast), `realtime/consumers.py` (group-add-before-DB-query replay buffer), and `hooks/use-match-socket.ts` (cursor replay, dedupe, gap REST catch-up, jittered backoff).
5. **Predictions, Milestones & Chat (3 min):** Show every-over (`0-5`/`6-10`/`11+`, `10/3/0`) + 6/10/15/20-over milestones (`20/8/0`), strict past/started-over locking (even on illegal wide/no-ball), `/profile` cross-match history, and chat rate limit (`5/10s -> 429`) + moderation (`422`).
6. **AI Features & Safety (3 min):** Walk through `ai_services/context.py`, `fallback.py`, and `services.py` — async post-commit commentary worker, DB-grounded `Ask the Match`, `is_prompt_injection()` pre-LLM short-circuit, and `8000ms` timeout so AI never blocks live scoring.
7. **Testing, Scalability & Trade-offs (3 min):** Cite `70/70` tests, `10/50/100` WS benchmarks (`PERFORMANCE_TEST_REPORT.md`), and honest answer to *"What breaks first at 100,000 fans?"* (single ASGI process FDs/memory, reconnect thundering herd, Redis command cap — solved via horizontal ASGI, edge micro-caching, pre-aggregated innings rollups, PgBouncer, and jittered backoff).
8. **Conclusion (1 min):** Recap live links, production safeguards, and immediate next improvements (valid Gemini key, simulator interval tuning, automated Playwright CI).

---

## 5. 30 Code-Grounded Interview Q&As

1. **How does a reconnecting fan recover missed balls?** `MatchStreamConsumer.connect()` joins the Redis group FIRST with `self.replaying=True`, queries `Ball.objects.filter(match_id=..., seq__gt=since).order_by("seq")`, buffers any live balls arriving during that query in `self.live_buffer`, drains them ascending skipping `seq <= max_sent_seq`, then sends `ready`.
2. **How do you guarantee sequence ordering?** Inside `record_delivery()`, `Match.objects.select_for_update()` serializes writes per match, computes `MAX(seq) + 1`, and enforces `UNIQUE(match, seq)` at the PostgreSQL level.
3. **What happens if a wide or no-ball happens first in an over?** `apply_delivery()` keeps `legal_balls` unchanged, so `over_number` stays `1`, while a `Ball` row exists for over 1 — so `submit_prediction()` locks Over 1 immediately on that very first illegal delivery.
4. **How do you avoid floating-point bugs with cricket overs?** `Innings.legal_balls` is stored as an integer; `format_overs()` uses `divmod(legal_balls, 6)`.
5. **What happens when Redis goes down?** In production, broadcasts fail cleanly without rolling back DB commits because `broadcast_payload` runs inside `transaction.on_commit`. Reconnecting clients recover every missed ball from PostgreSQL via `GET /api/matches/{id}/balls?since={seq}` or WS replay.
6. **How do you prevent duplicate events on the client?** `hooks/use-match-socket.ts` tracks `lastSeq` and deduplicates by `seq` before merging into UI state.
7. **How do you handle concurrent predictions for the same over?** `submit_prediction()` uses `select_for_update()` on the `Match` row plus DB `UniqueConstraint(user, match, innings, over_number)`, catching `IntegrityError` and returning HTTP `409`.
8. **How did you fix the `Innings 206` / `"Innings 1 is already closed."` bug?** `PredictionsPanel` previously initialized `nextOpen` to `{ innings: 1, over: 1 }`; clicking submit before `fetchMyPredictions` resolved sent `innings: 1`. Initializing to `null` and disabling submit until server sync fixes it cleanly.
9. **How do 6/10/15/20-over milestone predictions work?** Stored in `MilestonePrediction` with `UNIQUE(user, match, innings, milestone_overs)`, locked once over `M` starts, and scored (`20/8/0`) inside `record_delivery()` using `innings.total_runs` (including all-out early endings).
10. **How do you prevent users from predicting past overs?** Both frontend (over picker disables past/started overs from `open_overs`) and backend (`over_number < current_over` or `Ball` row exists → HTTP `400`).
11. **How is prediction history kept private per user?** `GET /api/predictions/me` requires `IsAuthenticated` and filters strictly by `user=request.user`.
12. **How do you prevent AI from inventing statistics?** `build_match_context()` injects the exact PostgreSQL snapshot, Gemini receives strict grounding instructions, unsupported queries are refused, and fallback uses deterministic DB lookups (`21/21` verified).
13. **How do you resist prompt injection?** `is_prompt_injection()` detects override attempts and short-circuits before calling Gemini, returning verified current score instead.
14. **Why doesn't AI slow down live scoring?** `enqueue_ball_commentary()` spawns a daemon thread inside `transaction.on_commit` strictly *after* `broadcast_payload()`. Gemini timeouts are capped at `8000ms`.
15. **What happens if Gemini returns 401 or times out?** `GeminiProvider` raises `AIUnavailableError`; `ask_the_match()` falls back to `grounded_fallback`, commentary keeps `FALLBACK` text, and chat moderation falls back to deterministic local safety rules.
16. **How do you prevent privilege escalation on signup?** `SignupSerializer.create()` ignores any client-supplied `role` and always assigns `User.Role.FAN`.
17. **Why isn't hiding the Admin link enough?** Every admin endpoint (`POST /simulate`, `GET /admin-check`, `POST /teams/sync`) enforces `IsAdminRole` on Django; `FAN` gets `403`, unauthenticated gets `401`.
18. **How does chat rate limiting work?** `post_chat_message()` checks recent DB message count for `(user, match)` within the last `10s` and raises `ChatRateLimitError` → HTTP `429` above `5` messages.
19. **How is chat abuse blocked without breaking normal cricket talk?** Deterministic local safety filter + optional Gemini JSON moderation returns HTTP `422`, audit-logs `REJECTED`, and never broadcasts via WebSocket.
20. **How does the simulator stay decoupled from web requests?** It runs as a separate worker (`manage.py run_simulator`) polling `Match.simulator_running` in PostgreSQL every tick.
21. **How does the simulator recover after a restart?** On restart it reads `MAX(seq)` and `current_innings_number` directly from PostgreSQL and continues cleanly.
22. **Why did you pick `RedisPubSubChannelLayer` instead of default `RedisChannelLayer`?** Default `RedisChannelLayer` polls Redis continuously (`BRPOP`/Lua scripts), burning Upstash's 500k commands/month free tier; Pub/Sub pushes events only when emitted.
23. **Why did you select Django Channels?** It integrates natively with Django ORM, DRF models, and SimpleJWT inside one ASGI codebase served by Daphne.
24. **How do you test WebSocket latency?** `backend/scripts/perf_benchmark.mjs` opens `10/50/100` concurrent sockets while `run_simulator` generates live deliveries, recording connect latency, delivery counts, duplicates, gaps, and fan-out spread.
25. **Why did 18/100 sockets fail handshake in the local benchmark?** Local dev had no Redis, so each socket ran a `0.45s` `_watch_db_for_updates()` poll against single-file SQLite; enabling `REDIS_URL` eliminates per-socket DB polling.
26. **What breaks first at 100,000 fans?** Single Daphne process file-descriptor/memory limits and reconnect thundering-herd DB queries on `GET /api/matches/demo` and `/balls?since=...`.
27. **How would you scale to 100,000 fans?** Horizontal ASGI nodes behind a load balancer, dedicated Redis/edge WS fan-out, `1-2s` CDN/Redis micro-caching for REST reads, pre-aggregated innings rollups, PgBouncer, and jittered client backoff (already implemented).
28. **Why use native `fetch` instead of Axios?** Smaller bundle, built-in Next.js caching options (`cache: "no-store"`), native TypeScript types, and zero extra dependency.
29. **How do you keep secrets out of Git and browser bundles?** All provider keys live in backend env vars (never `NEXT_PUBLIC_*`), `.gitignore` excludes `.env`, `db.sqlite3`, and `.venv`.
30. **Why were the past completed matches previously 5 overs?** `seed_past_completed_matches()` originally used `overs_limit=5` for quick seeding; updated to full `20` overs with `emit_events=False` so seeding ~750 deliveries runs fast without Redis/AI noise.
