# KRIKBUZZ LIVE — Stage 0 & Stage 1 Preparation Guide & Interview Q&A

> **Purpose:** Complete study & walkthrough preparation for **Stage 0 (Architecture & Workspace Inspection)** and **Stage 1 (Project Foundation)**.  
> **Rule:** Every claim below reflects what is **actually built and verified** as of 2026-12-22. Upcoming features are explicitly marked as *Designed (not yet implemented)*.

---

## 1. Quick Walkthrough Pitch

### 60-Second Summary
> "KRIKBUZZ LIVE is a real-time cricket match centre built as a monorepo with a **Next.js 16 (App Router, TypeScript)** frontend and a **Django 5.2 LTS + DRF + Django Channels (Daphne ASGI)** backend on **Python 3.12**. **Neon PostgreSQL** is our single source of truth, **Upstash Redis** will carry real-time pub/sub broadcasts using `RedisPubSubChannelLayer` to save free-tier commands, and **Google Gemini** sits behind a swappable provider layer so AI never blocks live ball delivery. In Stages 0 and 1, I locked the architecture, verified runtime compatibility, isolated a clean Python 3.12 virtual environment, configured environment-driven database/Redis/CORS settings, built the `GET /api/health` endpoint, wired a typed Next.js Fetch client, and verified tests, lint, production build, and Git secret protection."

---

## 2. Stage 0 — Decisions & "Why This, Not That?"

| Decision | Choice | Why We Chose It (and Trade-off) |
| --- | --- | --- |
| **Python version** | **Python 3.12.10** in `backend/.venv` | Django 5.2 LTS officially supports Python 3.10–3.13. All native wheels (`psycopg-binary`, `cryptography`, `msgpack`, `autobahn`, `cbor2`, `ujson`) installed cleanly on Windows with zero compilation errors. Python 3.15 is too new for guaranteed wheels. |
| **Backend server** | **Daphne (ASGI)** instead of Gunicorn/WSGI | WSGI only handles synchronous HTTP. Django Channels WebSockets require **ASGI**. Putting `"daphne"` first in `INSTALLED_APPS` makes `manage.py runserver` serve HTTP + WebSockets in dev too. |
| **Database** | **Neon PostgreSQL** (`psycopg` v3.3.10) | Managed Postgres free tier: **100 CU-hours/mo**, **1 GB storage/project**, **5 GB egress/mo**, auto-scales to zero after 5 min idle. Django 5.2 has built-in Psycopg 3 support + pooling. |
| **Channel layer** | **Upstash Redis** with `RedisPubSubChannelLayer` | Free tier: **500,000 commands/mo**, 250 MB, TLS `rediss://`. Standard `RedisChannelLayer` constantly polls Redis (`BRPOP`, sorted-set expiry cleanup, Lua scripts) even when idle, burning free quota fast. `RedisPubSubChannelLayer` cuts idle polling dramatically. |
| **In-memory fallback** | `InMemoryChannelLayer` when `REDIS_URL` is empty | Great for isolated unit tests & single-process dev without wasting Upstash quota. **Limitation:** Does *not* share messages across separate OS processes (e.g., simulator worker ↔ Daphne server). |
| **AI SDK** | `google-genai` behind provider abstraction | Keeps Gemini swappable via env vars, supports Pydantic structured outputs, and isolates all API keys strictly on the backend. Live feed never depends on AI availability. |
| **Frontend HTTP client** | Native `fetch` wrapper (`frontend/services/api.ts`) | Matches fixed stack requirement, zero extra bundle weight (no Axios needed), centralizes base URL, JSON parsing, JWT headers, and typed error handling (`ApiError`). |
| **Frontend version** | **Next.js 16.5.3 + React 19.3.1 + Tailwind 4.3.3** | Machine runs **Node v26.15.0**; Next.js 15 & 16 require `engines >= 20.9.0`. Verified clean `npm run lint` and Turbopack `npm run build` with 0 vulnerabilities. |
| **Deployment plan** *(upcoming Stage 15)* | Vercel (Next.js) + Railway (Django ASGI + Simulator worker) + Neon + Upstash | Render Free sleeps after 15 min (drops WebSockets), has no free worker, and expires Postgres in 30 days. Railway Free gives $5/mo credit & 3 services — using external Neon + Upstash keeps us to 2 Railway services (Web + Worker). |
| **External Cricket API** *(upcoming Stage 6)* | Secondary priority (`cricketdata.org`) | Directory only (teams/players), never the source of truth for the live `demo` match simulator. |
| **Brand assets** | Originals untouched in `assests/`; WebP copies in Stage 2 | Combined PNG size is ~18 MB (three 2688×1512 files). Converting to WebP in Stage 2 cuts load size drastically without losing original source files. |

---

## 3. Stage 1 — File-by-File Code Walkthrough

### Backend Files
1. **[backend/requirements.txt](file:///f:/250445/KrickBuzz/backend/requirements.txt)**
   - Minimal pinned ranges for Stage 1 only (`Django`, `djangorestframework`, `django-cors-headers`, `channels`, `channels-redis`, `daphne`, `psycopg[binary,pool]`, `python-dotenv`).
   - Heavy/later packages (`simplejwt`, `google-genai`, `pydantic`, `pytest`) are intentionally deferred to the stages that actually use them.
2. **[backend/config/settings.py](file:///f:/250445/KrickBuzz/backend/config/settings.py)**
   - Loads `backend/.env` using `python-dotenv`.
   - `_parse_database_url()` parses Neon `postgresql://` URLs including `sslmode` and `channel_binding`. Automatically sets:
     - `CONN_MAX_AGE = 0` and `DISABLE_SERVER_SIDE_CURSORS = True` when the host contains `-pooler.` (Neon PgBouncer transaction pooler compatibility).
     - `CONN_MAX_AGE = 60` for direct connections.
   - **Fail-fast safety:**
     - If `DJANGO_DEBUG=False` and `DJANGO_SECRET_KEY` is empty → raises `ImproperlyConfigured`.
     - If `DATABASE_URL` is empty and `USE_SQLITE_FOR_DEV=1` is NOT explicitly set → raises `ImproperlyConfigured`. This prevents silently deploying onto SQLite in production.
   - **Channel layer switch:** Uses `channels_redis.pubsub.RedisPubSubChannelLayer` if `REDIS_URL` is set, else `InMemoryChannelLayer`.
   - **App order:** `daphne` is first in `INSTALLED_APPS`; `corsheaders.middleware.CorsMiddleware` sits right after `SecurityMiddleware` and before `CommonMiddleware` so preflight `OPTIONS` requests return CORS headers properly.
   - **Timezone:** `TIME_ZONE = "Asia/Kolkata"`, `USE_TZ = True` (stored in UTC in PostgreSQL, aware datetimes everywhere).
3. **[backend/config/asgi.py](file:///f:/250445/KrickBuzz/backend/config/asgi.py)**
   - Mounts `ProtocolTypeRouter` splitting `"http"` (Django ASGI app) and `"websocket"` (`URLRouter(websocket_urlpatterns)` — empty list ready for Stage 9).
4. **[backend/config/urls.py](file:///f:/250445/KrickBuzz/backend/config/urls.py)**
   - Maps `/admin/` and `/api/health` (no trailing slash to match exact assessment contract).
5. **[backend/core/views.py](file:///f:/250445/KrickBuzz/backend/core/views.py)**
   - `health_check`: decorated with `@api_view(["GET"])` and `@permission_classes([AllowAny])`. Runs `SELECT 1` via `connection.cursor()` so a `200 {"status": "ok"}` response proves both the web process **and** the database connection are alive.
6. **[backend/core/tests.py](file:///f:/250445/KrickBuzz/backend/core/tests.py)**
   - 3 passing `TestCase` tests via `APIClient`:
     - Exact contract `200` + `{"status": "ok"}`.
     - `Access-Control-Allow-Origin: http://localhost:3000` returned for allowed origin.
     - No `Access-Control-Allow-Origin` header returned for untrusted origin (`https://evil.example.com`).
7. **Empty domain app scaffolds** (`core`, `accounts`, `teams`, `players`, `matches`, `predictions`, `chat`, `ai_services`, `realtime`)
   - Clean separation of responsibilities so models, serializers, services, and views stay modular as the project grows.

### Frontend Files
1. **[frontend/lib/config.ts](file:///f:/250445/KrickBuzz/frontend/lib/config.ts)**
   - Reads only `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL`, strips trailing slashes so URL concatenation never produces `//api/health`.
2. **[frontend/services/api.ts](file:///f:/250445/KrickBuzz/frontend/services/api.ts)**
   - Defines `ApiError` (carrying HTTP `status` + parsed `data`), generic `apiRequest<T>()`, and `checkBackendHealth()`.
   - Accepts optional `token` for `Authorization: Bearer ...` (ready for Stage 5 JWT auth).
   - Safely checks `content-type` before calling `response.json()` so non-JSON server errors (like a 502 HTML page) don't crash error handling.
3. **[frontend/components/health-status-card.tsx](file:///f:/250445/KrickBuzz/frontend/components/health-status-card.tsx)**
   - Marked `"use client"` because it runs a browser `useEffect` fetch to `GET /api/health` — this verifies live browser **CORS** end-to-end (server-side fetches bypass CORS).
   - Uses an `active` cleanup flag to avoid setting state after unmount.
4. **[frontend/app/page.tsx](file:///f:/250445/KrickBuzz/frontend/app/page.tsx) & [layout.tsx](file:///f:/250445/KrickBuzz/frontend/app/layout.tsx)**
   - Minimal Midnight Cricket foundation stub (`#081525`, `#11243A`, `#00D68F`, `#F5B942`, `#FF5364`). Full design system arrives in Stage 2.

### Repo & Secrets Hygiene
- **[.gitignore](file:///f:/250445/KrickBuzz/.gitignore)** excludes `Task.txt`, `.env`, `.env.*` (with `!.env.example`), `backend/.venv/`, `node_modules/`, `.next/`, test artifacts, and OS/editor files.
- **[frontend/.gitignore](file:///f:/250445/KrickBuzz/frontend/.gitignore)** updated with `!.env.example` so `frontend/.env.example` is tracked while `frontend/.env.local` is ignored.
- Confirmed via `git check-ignore -v` that `Task.txt`, `backend/.venv`, `backend/.env`, `frontend/.env.local`, and `frontend/node_modules` are all ignored.

---

## 4. Verification Evidence (Actual Outputs)

| Check | Command | Actual Result |
| --- | --- | --- |
| Python 3.12 | `py -3.12 --version` | `Python 3.12.10` |
| Backend check | `manage.py check` *(with `USE_SQLITE_FOR_DEV=1`)* | `System check identified no issues (0 silenced).` |
| Backend tests | `manage.py test core --verbosity=2` | `Ran 3 tests in 0.009s — OK` |
| ASGI & Redis imports | `python -c "import config.asgi, channels_redis.pubsub, psycopg"` | `ProtocolTypeRouter`, `RedisPubSubChannelLayer`, `psycopg 3.3.10` |
| Frontend lint | `npm run lint` | Passed (0 errors) |
| Frontend build | `npm run build` | Compiled in `3.8s`, TypeScript `2.5s`, static prerender `358ms` |
| Security / ignores | `git check-ignore -v ...` | All 5 sensitive/heavy paths properly ignored |

> **Honest status note:** Live `manage.py migrate` against **Neon PostgreSQL** has **not** been executed yet because `backend/.env` is waiting for your real Neon `DATABASE_URL` and `DJANGO_SECRET_KEY`. Never claim it ran until you actually execute it and verify output.

---

## 5. Common Failure Scenarios & Debugging

1. **`ImproperlyConfigured: DATABASE_URL is not set`**
   - *Cause:* `backend/.env` doesn't exist yet or `DATABASE_URL=` is blank.
   - *Fix:* Copy `backend/.env.example` → `backend/.env` and paste your Neon direct PostgreSQL URL.
2. **Browser shows `Failed to fetch` / CORS error on `HealthStatusCard`**
   - *Cause:* Django server isn't running, `NEXT_PUBLIC_API_URL` mismatches backend port, or frontend origin (`http://localhost:3000` vs `http://127.0.0.1:3000`) isn't in `CORS_ALLOWED_ORIGINS`.
   - *Fix:* Verify both URLs match exactly and `CorsMiddleware` is above `CommonMiddleware`.
3. **Neon connection slow on first hit (~1–3s)**
   - *Cause:* Neon free-tier compute auto-scales to zero after 5 minutes of inactivity.
   - *Fix:* Expected cold-start behavior on free tier. Keep a quick ping during demos or before the walkthrough.
4. **Upstash Redis commands spiking unexpectedly**
   - *Cause:* Accidentally switching back to `RedisChannelLayer` instead of `RedisPubSubChannelLayer`, or leaving idle background processes open.
   - *Fix:* Keep `channels_redis.pubsub.RedisPubSubChannelLayer` and use `InMemoryChannelLayer` for unit tests.
5. **Simulator doesn't reach connected WebSocket clients**
   - *Cause:* Running with `InMemoryChannelLayer` (`REDIS_URL` empty) across two separate processes (simulator process vs Daphne server process).
   - *Fix:* In-memory channel layers only work inside one process. Set `REDIS_URL` (Upstash) whenever running the simulator and Daphne separately.

---

## 6. Interview Questions & Strong Answers (20 Questions)

### A. Architecture & Python Environment
**Q1. Why did you choose a monorepo with separate `frontend/` and `backend/` folders?**  
Keeps TypeScript UI and Python API clearly decoupled so they deploy independently (Vercel for Next.js, Railway for Django/ASGI/simulator), while keeping docs, `.env.example`, and Git history synchronized in one repo.

**Q2. Why did you install Python 3.12 in a separate `.venv` instead of using Python 3.15?**  
Django 5.2 LTS officially supports Python 3.10–3.13. Bleeding-edge Python versions often lack pre-compiled Windows wheels for C-extension packages like `psycopg-binary`, `cryptography`, and `msgpack`. Using a dedicated `backend/.venv` with Python 3.12 guarantees reproducible installs without polluting global packages.

**Q3. Why Django REST Framework + Django Channels instead of Next.js API routes alone?**  
Next.js serverless API routes cannot hold persistent WebSocket connections or run an indefinite background match simulator. Django + Channels (ASGI) handles both REST APIs and long-lived WebSockets, shares Django ORM models with the simulator worker, and keeps secrets server-side.

**Q4. Why do you split the simulator into a separate management command (`run_simulator`)?**  
The simulator must keep generating balls even when zero browsers are open and must never rely on `setInterval` in React or an open HTTP request. Running it as an independent worker reading `Match.simulator_running` from PostgreSQL makes it resilient to browser disconnects and process restarts.

### B. Django, ASGI & Configuration
**Q5. What is the difference between WSGI and ASGI, and why does `daphne` sit first in `INSTALLED_APPS`?**  
WSGI is synchronous and request-response only (one call per HTTP request). ASGI is asynchronous and supports long-lived protocols like WebSockets alongside HTTP. Placing `"daphne"` first overrides `manage.py runserver` to boot an ASGI server locally so WebSockets work during development.

**Q6. Why does `config/asgi.py` use `ProtocolTypeRouter`?**  
It inspects the incoming connection protocol and routes `"http"` traffic to the standard Django app while routing `"websocket"` traffic to Django Channels' `URLRouter`.

**Q7. Why did you make `settings.py` raise `ImproperlyConfigured` when `DATABASE_URL` or `DJANGO_SECRET_KEY` is missing?**  
Fail-fast configuration catches misconfigured deployments at startup rather than silently falling back to an ephemeral SQLite file or a predictable secret key in production.

**Q8. Why does `GET /api/health` execute `SELECT 1` instead of just returning `{"status": "ok"}`?**  
A bare JSON response only checks that the web server responds. Running `SELECT 1` verifies the backend can actually reach and query PostgreSQL.

**Q9. What is the purpose of `django-cors-headers` middleware order?**  
`CorsMiddleware` must run before `CommonMiddleware` (and any middleware that returns early responses) so browsers receive `Access-Control-Allow-Origin` headers on both normal requests and `OPTIONS` preflight requests.

**Q10. Why store `TIME_ZONE = "Asia/Kolkata"` with `USE_TZ = True`?**  
With `USE_TZ = True`, Django stores all timestamps safely in UTC in PostgreSQL (preventing ambiguity and DST bugs) and converts to IST (`Asia/Kolkata`) only for display or admin interfaces.

### C. Database & Redis
**Q11. Why does `_parse_database_url()` disable server-side cursors when the hostname contains `-pooler.`?**  
Neon's pooled endpoint uses PgBouncer in **transaction pooling mode**, which can assign different physical backend connections between transactions. PostgreSQL server-side cursors live on a single backend session, so Django throws cursor errors unless `DISABLE_SERVER_SIDE_CURSORS = True` and `CONN_MAX_AGE = 0` are set.

**Q12. Why use `psycopg` v3 (`psycopg[binary,pool]`) instead of `psycopg2`?**  
Django 5.2 supports Psycopg 3 natively with better async support, modern typing, and built-in connection pooling via `psycopg_pool`.

**Q13. Why `RedisPubSubChannelLayer` instead of the default `RedisChannelLayer`?**  
The default layer stores messages in Redis lists/sorted sets and continuously polls with `BRPOP`, `ZREMRANGEBYSCORE`, and Lua scripts — burning Upstash's 500k commands/month free tier even while idle. `RedisPubSubChannelLayer` uses Redis Pub/Sub directly with far lower idle command overhead.

**Q14. What happens if two processes run with `InMemoryChannelLayer`?**  
Messages never cross process boundaries because memory isn't shared between the simulator process and the Daphne server process. That's why `InMemoryChannelLayer` is strictly for isolated unit tests and single-process checks, while Redis is required for multi-process live broadcasting.

**Q15. Why is Redis NOT our source of truth for missed balls?**  
Redis Pub/Sub is fire-and-forget: if a client disconnects when a ball is published, Redis does not retain it for replay. PostgreSQL stores every ball with `UNIQUE(match, seq)` so reconnecting clients can always recover missed deliveries.

### D. Frontend, Security & Next.js
**Q16. Why is `HealthStatusCard` a `"use client"` component instead of fetching inside `page.tsx`?**  
In Next.js App Router, `page.tsx` is a Server Component — fetches run on the Node server and bypass browser CORS checks. Running the health fetch inside a `"use client"` component proves the real browser → Django CORS policy works.

**Q17. What is the security difference between `GEMINI_API_KEY` and `NEXT_PUBLIC_API_URL`?**  
Anything prefixed with `NEXT_PUBLIC_` is bundled directly into client-side JavaScript and visible to every user in DevTools. Secret keys (`GEMINI_API_KEY`, `DATABASE_URL`, `REDIS_URL`, `CRICKET_API_KEY`, `DJANGO_SECRET_KEY`) never have that prefix and live exclusively in `backend/.env`.

**Q18. Why check `content-type` before calling `response.json()` in `apiRequest`?**  
If Django or a reverse proxy crashes and returns an HTML `500`/`502` page, calling `response.json()` blindly throws a confusing JSON parse error instead of surfacing the real HTTP status code in `ApiError`.

**Q19. Why test CORS against BOTH `http://localhost:3000` and `https://evil.example.com`?**  
Testing only the happy path misses overly permissive configs like `CORS_ALLOW_ALL_ORIGINS = True`. Negative testing proves untrusted origins do not receive `Access-Control-Allow-Origin`.

**Q20. Preview of the 3 Mandatory Assessment Questions (Design-Level Right Now)**
1. **How will reconnecting replay missed balls?** → Join Channels group *first*, buffer incoming live events, query PostgreSQL for `seq > since` ordered ASC, emit DB results, drain buffered events with `seq > max_sent_seq`, then stream live; client deduplicates by `seq`. *(Full code & tests in Stage 9.)*
2. **How will you prevent AI from inventing statistics?** → Inject exact PostgreSQL match snapshot JSON into Gemini's prompt at low temperature, instruct it to admit unavailable facts, keep deterministic fallback commentary, and evaluate on 15+ questions. *(Full code & report in Stage 12.)*
3. **What breaks first at 100,000 fans?** → Single ASGI process WebSocket memory/fan-out, Postgres read spikes on reconnect storms, and Upstash free-tier command/throughput limits. *(Will benchmark 10/50/100 clients in Stage 14.)*

---

## 7. Quick Revision Cheat Sheet

| Item | Exact Value |
| --- | --- |
| Python | `3.12.10` (`backend/.venv`) |
| Django / DRF | `5.2.20` / `3.18.3` |
| Channels / channels-redis / Daphne | `4.3.2` / `4.3.0` / `4.2.3` |
| Psycopg | `3.3.10` (`binary,pool`) |
| Next.js / React / Tailwind | `16.5.3` / `19.3.1` / `4.3.3` |
| Node.js / npm | `v26.15.0` / `11.21.3` |
| Health endpoint | `GET /api/health` → `200 {"status": "ok"}` |
| Backend tests run | `3/3` passed (`core.tests.HealthCheckTests`) |
| Neon free limits | `100 CU-hrs/mo`, `1 GB` storage, `5 GB` egress, `5 min` scale-to-zero |
| Upstash free limits | `500,000 cmds/mo`, `250 MB`, `10 GB` bandwidth |
| Excluded from Git | `Task.txt`, `.env`, `.env.local`, `backend/.venv/`, `frontend/node_modules/`, `.next/` |

---

## 8. Useful Commands for Walkthrough Demo

```powershell
# Backend check + tests (isolated local check without Neon .env)
cd f:\250445\KrickBuzz\backend
$env:USE_SQLITE_FOR_DEV="1"
$env:DJANGO_DEBUG="True"
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test core --verbosity=2

# Start backend with live Neon backend/.env
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000

# Frontend lint, build & dev
cd f:\250445\KrickBuzz\frontend
npm run lint
npm run build
npm run dev
```
