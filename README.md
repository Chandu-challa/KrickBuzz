# KRIKBUZZ LIVE

A real-time, full-stack cricket match centre built for the **India AI Open Round 2 — Full Stack Developer Assessment**. Features the **Midnight Cricket** design system (dark + light modes), zero-gap Django Channels WebSocket streaming with sequence-ordered replay, balanced 11-player fictional clubs across a 10-match round-robin schedule, a full 360° animated oval ground live tracker (Ground / Pitch Map / Wagon Wheel), over-by-over predictions & leaderboard, moderated fan chat, and grounded AI commentary / Q&A powered by Google Gemini with deterministic PostgreSQL fallback.

---

## Feature Completion Status (Stages 0–14 Complete)

| Feature | Status | Notes |
|---|---|---|
| Auth & Roles (`FAN` / `ADMIN`) | Complete | SimpleJWT, hashed passwords, forced `FAN` signup, `409` dup check, redirect to `/matches/demo` |
| Teams & Players Directory | Complete | 5 original clubs × 11 players = **55 fictional players** (`3 BAT / 1 WK / 3 AR / 4 BWL`), search, filter, pagination, role-grouped XI, CricketData.org adapter + ADMIN sync |
| Match Simulator & Scoring Engine | Complete | `demo` match ID, independent `run_simulator` worker, legal/wide/no-ball/bye/leg-bye/4/6/wicket/run-out, atomic `select_for_update`, realistic shot/speed/length commentary |
| Multi-Innings & Fixture Schedule | Complete | All **10 unique club pairings** (`1` Live, `3` Completed 2-innings past matches, `6` Upcoming), both-innings scorecards, result/chase banner |
| Real-Time WebSockets & Replay | Complete | `/ws?matchId=demo&since={seq}`, zero-gap group-first buffer algorithm, client dedupe + jittered backoff + REST catch-up, local cross-process DB tailer when Redis is unset |
| Live Broadcast UI | Complete | 360° oval ground tracker, Pitch Map, Wagon Wheel, animated ball & runs display, crease strip, Fall of Wickets, Over-by-Over bar chart, share link |
| Predictions & Leaderboard | Complete | `0-5`, `6-10`, `11+`, pre-over locking (even on illegal 1st ball), `409` dup, `10`/`3`/`0` scoring incl. extras, live WS leaderboard |
| Fan Chat & Moderation | Complete | 5 msgs / 10s rate limit (`429`), local rules + Gemini moderation (`422` reject, audit-logged, never broadcast) |
| Grounded AI Integration | Complete | `google-genai` (`8s` timeout), non-blocking post-commit daemon commentary, `POST /api/matches/{id}/ask`, prompt-injection guard, `21/21` fallback matrix (`AI_EVALUATION_REPORT.md`) |
| Admin Console | Complete | `/admin-panel` — simulator start/stop/step, KPI counters, external sync trigger, health status (RBAC enforced server-side) |
| Testing, Security & Benchmarks | Complete | `64/64` Django tests, `check --deploy` 0 issues, `10/50/100` WS load benchmark (`PERFORMANCE_TEST_REPORT.md`), `eslint`/`tsc`/`next build` 13/13 routes green |
| Production Deployment (Stage 15) | Pending | Ready for Vercel + Railway + Neon + Upstash + Gemini env setup |

---

## Tech Stack

- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, Framer Motion, Lucide React (`AppIcon` system), React Hook Form, Zod, Native Fetch & WebSocket.
- **Backend:** Python `3.12`, Django `5.2 LTS`, Django REST Framework, SimpleJWT, Django Channels (`daphne` ASGI), `channels-redis` (`RedisPubSubChannelLayer`), PostgreSQL (`psycopg 3`, SQLite dev fallback), `google-genai`.

---

## Local Setup

### 1. Backend (`backend/`)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:USE_SQLITE_FOR_DEV = "1"
$env:DJANGO_DEBUG = "True"

python manage.py migrate
python manage.py seed_directory      # 5 clubs × 11 players = 55 players
python manage.py seed_demo_match     # demo match + 3 completed 2-innings matches + 6 upcoming

# Terminal 1 — ASGI HTTP + WebSocket server
python manage.py runserver 0.0.0.0:8000

# Terminal 2 — Independent live ball simulator
python manage.py run_simulator --match-id=demo --auto-start --interval=2.5
```

> To connect **Neon PostgreSQL**, **Upstash Redis**, **Google Gemini**, or **CricketData.org**, copy `backend/.env.example` → `backend/.env` and fill in your credentials (never commit `.env`).

### 2. Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` (or `http://localhost:3001` if port 3000 is busy). Optional: copy `frontend/.env.example` → `frontend/.env.local`.

---

## Creating Test Accounts (`FAN` / `ADMIN`)

- **FAN account:** Register directly on `/register` (public signup always forces `FAN` role).
- **ADMIN account:** Create locally via Django CLI (never hardcode real passwords in Git):
```powershell
python manage.py createsuperuser
```

---

## Verification & Test Commands

```powershell
# Backend full test suite (64 tests)
$env:USE_SQLITE_FOR_DEV="1"; $env:DJANGO_DEBUG="True"
.\backend\.venv\Scripts\python.exe .\backend\manage.py test core matches accounts teams realtime predictions chat ai_services

# Backend migration & production security checks
.\backend\.venv\Scripts\python.exe .\backend\manage.py makemigrations --check --dry-run
.\backend\.venv\Scripts\python.exe .\backend\manage.py check --deploy

# Live REST + 10/50/100 concurrent WebSocket benchmark (requires running backend)
node backend/scripts/perf_benchmark.mjs

# Frontend lint, typecheck & production build
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

---

## Key Documentation & Reports

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, DB schema, WS replay algorithm, trade-offs
- [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) — Complete stage-by-stage log
- [AI_EVALUATION_REPORT.md](AI_EVALUATION_REPORT.md) — 21-question grounded Q&A evaluation outputs
- [PERFORMANCE_TEST_REPORT.md](PERFORMANCE_TEST_REPORT.md) — Measured REST, 10/50/100 WS concurrency & reconnect replay results + **Walkthrough Q3**
- [GEMINI_IMAGE_PROMPTS.md](GEMINI_IMAGE_PROMPTS.md) — Original brand asset generation prompts
- `docs/STAGE_*_PREPARATION.md` — Detailed walkthrough guides & interview Q&As for Stages 0–14

---

## AI Usage Log

- **Development Mentor / Pair Programmer:** Google Antigravity used stage-by-stage for architecture review, scaffolding, debugging, test suites, benchmarking scripts, and interview preparation docs. Every change was reviewed and verified locally via automated tests, builds, and live probes.
- **Runtime Application AI:** Google Gemini (`google-genai`, configurable model via `GEMINI_MODEL`, `8000ms` timeout) used solely for non-blocking ball commentary enhancement, PostgreSQL-grounded `Ask the Match` Q&A, and optional chat moderation with deterministic local fallbacks.
