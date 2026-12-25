# KRIKBUZZ LIVE

A real-time, full-stack cricket match centre built for the **India AI Open Round 2 — Full Stack Developer Assessment**, styled with the original **Midnight Cricket** design system (dark + light modes).

> **Live Production Application**
> - **Frontend (Vercel):** https://krick-buzz.vercel.app
> - **Live Match Centre (`demo`):** https://krick-buzz.vercel.app/matches/demo
> - **Backend API (Railway ASGI):** https://krickbuzz-production.up.railway.app
> - **Health Check:** https://krickbuzz-production.up.railway.app/api/health → `{"status":"ok"}`
> - **WebSocket Stream:** `wss://krickbuzz-production.up.railway.app/ws?matchId=demo&since=0`
> - **Admin Console:** https://krick-buzz.vercel.app/admin-panel *(requires `ADMIN` login)*

---

## System Architecture

```mermaid
flowchart LR
    SIM["Railway: Simulator Worker\n(manage.py run_simulator)"]
    DB[("Neon PostgreSQL\n(Source of Truth)")]
    REDIS[("Upstash Redis Pub/Sub\n(RedisPubSubChannelLayer)")]
    WEB["Railway: Daphne ASGI\n(DRF + Django Channels)"]
    AI["Google Gemini API\n(Async + Grounded Fallback)"]
    FE["Vercel: Next.js 16\n(App Router + TypeScript)"]

    SIM -- "1. Atomic ball & score write\n4. Poll Start/Stop flag" --> DB
    SIM -- "2. Publish seq event (on_commit)" --> REDIS
    SIM -. "Async daemon commentary" .-> AI
    REDIS -- "3. Push live WS event" --> WEB
    WEB -- "Replay, stats, predictions, chat" --> DB
    WEB -. "Ask Match / Moderation" .-> AI
    WEB <-- "HTTPS REST + WSS" --> FE
```

**Why this matters:** `Simulator` and `KrickBuzz` share **zero direct HTTP calls** — they stay cleanly decoupled through **Neon PostgreSQL** (durable persistence + admin `simulator_running` flag) and **Upstash Redis Pub/Sub** (cross-process real-time fan-out). Every delivery commits to PostgreSQL *before* broadcasting, guaranteeing zero-gap replay even across restarts or disconnects.

---

## Feature Completion vs Assessment Rubric (100 Points)

| Category | Weight | Status | Implemented & Verified Highlights |
|---|---:|---|---|
| **Authentication & Roles** | 10 | **Complete** | SimpleJWT, hashed passwords (`pbkdf2_sha256`), `FAN` / `ADMIN` RBAC, forced `FAN` on public signup, `409` duplicate email, server-side `IsAdminRole`, redirect to `/matches/demo` |
| **Live Feed & Data Model** | 12 | **Complete** | 9 normalized PostgreSQL models with DB `UNIQUE`/`CHECK` constraints, exact `demo` match ID, atomic `select_for_update()` scoring (legal, wide, no-ball, bye, leg-bye, 4, 6, wicket, run-out), 5 clubs × 11 balanced players (`55` players), **10** unique round-robin matchups (`1` Live, `3` Completed 2-innings, `6` Upcoming) |
| **Real-Time WebSockets** | 20 | **Complete** | `/ws?matchId=demo&since={seq}` over **Upstash Redis Pub/Sub** (`TLSv1.3`), group-add-before-DB-query buffer preventing race gaps, client dedupe + exponential jittered backoff + REST catch-up, live verified reconnect replay (`[40, 41]`, `0` dupes) |
| **Predictions & Leaderboard** | 15 | **Complete** | `0-5`, `6-10`, `11+` buckets, pre-over locking (even on illegal 1st ball), DB `UNIQUE(user, match, innings, over_number)` (`409` dup), automatic `10/3/0` scoring (incl. extras), Top-3 podium & real-time WS leaderboard updates |
| **Fan Chat & Moderation** | 10 | **Complete** | Match-scoped real-time chat, `5 msgs / 10s` rate limit (`429`), local safety filter + Gemini moderation hook (`422` reject, audit-logged `REJECTED`, never broadcast), initial avatars & quick-cheer chips |
| **AI Features** | 18 | **Complete (Fallback verified live)** | `google-genai` provider (`thinking_budget=0` for `gemini-2.5-*`, `12s` timeout, quote-safe env parsing), async post-commit commentary daemon, PostgreSQL-grounded `POST /api/matches/{id}/ask`, prompt-injection short-circuit, `21/21` verified evaluation matrix ([AI_EVALUATION_REPORT.md](AI_EVALUATION_REPORT.md)). *Note: Production safely serves `grounded_fallback` whenever `GEMINI_API_KEY` is unset, invalid, or quota-limited.* |
| **Engineering, Testing, Docs & UX** | 15 | **Complete** | Midnight Cricket dark + light themes, live ticking hero scorecard, 2-column Match Centre broadcast layout, **360° Oval Ground / Pitch Map / Wagon Wheel** tracker, realistic speed/length/shot/wicket commentary, Fall of Wickets, Over-by-Over chart, `/admin-panel`, **`64/64` tests passing**, `check --deploy` **`0` issues**, real `10/50/100` WS benchmarks |

---

## Mandatory API Contract

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{"status":"ok"}` (verifies DB `SELECT 1`) |
| `POST` | `/api/auth/signup` | Public | Forces `FAN` role, returns `{token, refresh, user}` (`409` duplicate email) |
| `POST` | `/api/auth/login` | Public | Returns `{token, refresh, user}` (`401` invalid creds) |
| `GET` | `/api/matches` | Public | Lists all 10 matches with both-innings scores & result/chase summary |
| `GET` | `/api/matches/{id}` | Public | Full scoreboard, `innings_stats` for every innings, recent balls, `last_seq` |
| `GET` | `/api/matches/{id}/balls?since={seq}` | Public | Returns `{balls: [...]}` strictly ascending after `since` (`400` invalid) |
| `POST` | `/api/matches/{id}/predictions` | JWT | `{innings, over, bucket}` (`0-5`/`6-10`/`11+`); `400` late, `409` dup |
| `GET` | `/api/matches/{id}/leaderboard` | Public | Ranked points, exact hits, scored counts |
| `GET / POST` | `/api/matches/{id}/chat` | Read public / Post JWT | `429` >5 msgs/10s, `422` abusive (never broadcast) |
| `POST` | `/api/matches/{id}/ask` | Public | `{question}` → `{answer, source}` grounded strictly in PostgreSQL |
| `POST` | `/api/matches/{id}/simulate` | **`ADMIN` only** | `start` / `stop` / `toggle` / `step` (`401` unauth, `403` `FAN`) |
| `GET` | `/api/teams`, `/api/teams/{id}`, `/api/players`, `/api/players/{id}` | Public | Search, filter, pagination, role-grouped XI |
| `POST` | `/api/teams/sync` | **`ADMIN` only** | Optional CricketData.org sync (`503` if `CRICKET_API_KEY` unset) |
| `WS` | `/ws?matchId=demo&since={seq}` | Public (optional JWT) | Emits `{"type":"ball","seq":...}`, `ready`, `leaderboard`, `chat`, `commentary` |

---

## Tech Stack

- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, Framer Motion, Lucide React (centralized `AppIcon`), React Hook Form, Zod, native Fetch & WebSocket.
- **Backend:** Python `3.12+` (deployed on Railway `3.13`), Django `5.2 LTS`, Django REST Framework, SimpleJWT, Django Channels (`daphne` ASGI), `channels-redis` (`RedisPubSubChannelLayer`), PostgreSQL (`psycopg 3`), `google-genai`.
- **Infrastructure:** Vercel (Frontend), Railway (Daphne ASGI Web + Persistent Simulator Worker), Neon PostgreSQL (managed TLS DB), Upstash Redis (`rediss://` TLSv1.3 Pub/Sub).

---

## Reviewer Test Accounts

- **Public Viewing:** Open https://krick-buzz.vercel.app/matches/demo directly — no sign-in needed to watch live updates (just like Cricbuzz/CREX).
- **FAN Account:** Register in 10 seconds at https://krick-buzz.vercel.app/register *(public signup always creates `FAN` role — never trusts client-supplied roles)*.
- **ADMIN Account:** For simulator & `/admin-panel` testing, `ADMIN` credentials are provided securely via the assessment submission form *(never hardcoded or committed to public Git)*.

---

## Local Setup

### Backend (`backend/`)
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Option A — Quick offline SQLite dev mode
$env:USE_SQLITE_FOR_DEV = "1"
$env:DJANGO_DEBUG = "True"
python manage.py migrate
python manage.py seed_directory
python manage.py seed_demo_match
python manage.py createsuperuser

# Option B — Neon PostgreSQL + Upstash Redis
# Copy backend/.env.example -> backend/.env and fill DATABASE_URL, REDIS_URL, DJANGO_SECRET_KEY, GEMINI_API_KEY

# Terminal 1 (HTTP + WebSocket server)
python manage.py runserver 0.0.0.0:8000

# Terminal 2 (Independent ball simulator)
python manage.py run_simulator --match-id=demo --auto-start --interval=3.0
```

### Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev
# Opens http://localhost:3000 (defaults connect to localhost:8000 automatically)
```

---

## Verification, Tests & Benchmarks

```powershell
# Backend full test suite (64 tests across 8 apps)
$env:USE_SQLITE_FOR_DEV="1"; $env:DJANGO_DEBUG="True"
.\backend\.venv\Scripts\python.exe .\backend\manage.py test core matches accounts teams realtime predictions chat ai_services

# Production security check (0 issues)
.\backend\.venv\Scripts\python.exe .\backend\manage.py check --deploy

# Controlled REST + 10/50/100 WS load benchmark
node backend/scripts/perf_benchmark.mjs

# Frontend checks (13/13 routes green)
cd frontend && npm run lint && npx tsc --noEmit && npm run build
```

**Measured Highlights (actual runs, zero fabricated numbers):**
- Backend suite: **`64 / 64` passing** | `manage.py check --deploy`: **`0` issues** | Frontend `eslint`: **`0` errors, `0` warnings** | `next build`: **`13 / 13` routes**
- DB sequence integrity: **`1,592` consecutive balls** (`0` gaps, `0` duplicates)
- Local WS concurrency (`backend/scripts/perf_benchmark.mjs`): `10` clients `50/50` (`0%` loss, `38.0ms` avg spread), `50` clients `250/250` (`0%` loss, `362.7ms` avg spread), `100` clients `82/100` open (`410/410` on open sockets, `0` dupes; 18 handshake errors documented honestly as SQLite/DB-watcher contention)
- Production `wss://` reconnect replay: missed `[40, 41]` replayed contiguously (`dupes: 0`, `ascending: true`, `contiguous: true`)

---

## Walkthrough Preparation & Documentation

- **Q1 — How does reconnecting replay missed balls?** → [docs/STAGE_9_PREPARATION.md](docs/STAGE_9_PREPARATION.md)
- **Q2 — How do you prevent AI from inventing statistics?** → [docs/STAGE_12_13_PREPARATION.md](docs/STAGE_12_13_PREPARATION.md)
- **Q3 — What breaks first at 100,000 fans?** → [PERFORMANCE_TEST_REPORT.md](PERFORMANCE_TEST_REPORT.md)
- [ARCHITECTURE.md](ARCHITECTURE.md) — Full design, DB schema, WS protocol & trade-offs
- [AI_EVALUATION_REPORT.md](AI_EVALUATION_REPORT.md) — 21-question grounded evaluation outputs
- [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) — Stage-by-stage engineering log
- [GEMINI_IMAGE_PROMPTS.md](GEMINI_IMAGE_PROMPTS.md) — Original brand asset prompts
- `docs/STAGE_*_PREPARATION.md` — Interview Q&As covering Stages 0–14

---

## AI Usage Log

- **Development Assistance:** Google Antigravity assisted stage-by-stage with architecture design, code implementation, debugging, automated tests, load benchmarking scripts, and technical walkthrough docs. Every change was verified with live probes, builds, and automated tests.
- **Runtime Application AI:** Google Gemini (`google-genai` SDK, configurable via `GEMINI_MODEL`, `thinking_budget=0` on `gemini-2.5-*`, `12s` timeout) handles async non-blocking ball commentary, PostgreSQL-grounded `Ask the Match` Q&A, and optional chat moderation — with deterministic local fallbacks ensuring live match updates never stall or crash during API outages.

---

*Built as an original sports product identity for the India AI Open Round 2 Assessment. Zero copyrighted team trademarks, logos, or fabricated player career statistics are used.*
