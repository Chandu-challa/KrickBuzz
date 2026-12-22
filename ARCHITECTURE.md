# KRIKBUZZ LIVE — System Architecture

> **Stage 0 Architecture Blueprint** (Last updated: 2026-12-21 IST)  
> Status: Approved in principle. Code implementation begins only after Stage 1 plan approval.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js App Router + TypeScript)"]
  REST["Django REST Framework + SimpleJWT"]
  WS["Django Channels (ASGI: Daphne)"]
  Sim["Simulator Worker (manage.py run_simulator)"]
  AI["AI Service Layer (Provider Abstraction)"]
  Gemini["Google Gemini API (google-genai)"]
  Ext["External Cricket API (cricketdata.org, Stage 6)"]
  DB[("Neon PostgreSQL (Source of Truth)")]
  Redis[("Upstash Redis (Channel Layer: Pub/Sub)")]

  Browser -- "HTTP/JSON + Bearer JWT" --> REST
  Browser -- "WebSocket /ws?matchId=demo&since=seq" --> WS
  REST --> DB
  WS -- "1. Join group, 2. Replay missed balls" --> DB
  WS <--> Redis
  Sim -- "Atomic Tx: Persist Ball + Score" --> DB
  Sim -- "on_commit: group_send" --> Redis
  Sim -. "Non-blocking background task" .-> AI
  AI --> Gemini
  AI -- "Save commentary / moderation" --> DB
  AI -- "Broadcast commentary update" --> Redis
  REST -- "Admin Sync only" --> Ext
```

### Core Architectural Principles
1. **PostgreSQL is the single source of truth.** Redis is only a real-time message bus and is never trusted for guaranteed replay.
2. **Never broadcast unpersisted deliveries.** Every ball is written inside `transaction.atomic()` with row-level locking (`select_for_update()`), and Channels `group_send` runs only inside `transaction.on_commit(...)`.
3. **AI never blocks the live match feed.** Ball broadcasts ship immediately with deterministic fallback commentary; Gemini runs asynchronously afterward. If Gemini fails, times out, or hits rate limits, the simulator and scoreboard continue uninterrupted.
4. **No secrets in frontend or Git.** Gemini keys, database URLs, Redis credentials, JWT secrets, and cricket API keys live exclusively in backend environment variables.
5. **External cricket API is secondary.** It populates only the team/player directory (Stage 6) and never drives the live demo match simulator.

---

## 2. Technology Stack & Verified Compatibility

| Layer | Choice | Verified Compatibility Notes |
| --- | --- | --- |
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Framer Motion, React Hook Form, Zod | Installed Node.js is **v26.15.0** (npm 11.21.3). Next.js 15 & 16 require `engines: >=20.9.0`, so Node 26 satisfies engine checks. We will pin exact tested versions in Stage 1. |
| **Backend** | Python **3.12** (dedicated `backend/.venv`), Django **5.2 LTS**, DRF, SimpleJWT | Django 5.2 LTS natively supports Python 3.10–3.13. Existing Python 3.15 installation stays untouched. |
| **Real-Time** | Django Channels **4.2+**, `channels-redis` **4.2+**, Daphne **4.x** (ASGI) | Full support on Python 3.12 & Django 5.2. |
| **Database** | **Neon PostgreSQL** via `psycopg[binary,pool]>=3.1.18` | Free tier: **100 CU-hours/month**, **1 GB storage/project**, **5 GB egress/month**, scales to zero after 5 min idle. Use **direct** connection (or session pooling) for migrations and `select_for_update()` transactions; set `DISABLE_SERVER_SIDE_CURSORS=True` if using PgBouncer transaction pooling. |
| **Channel Layer** | **Upstash Redis** (`rediss://` TLS TCP) in multi-process/production; `InMemoryChannelLayer` in isolated unit tests | Free tier: **500,000 commands/month**, 250 MB, 10 GB bandwidth. **Important:** Default `RedisChannelLayer` polls Redis constantly (`BRPOP`, `ZREMRANGEBYSCORE`, Lua scripts), which burns free-tier commands quickly. Prefer **`RedisPubSubChannelLayer`** to drastically reduce idle polling commands, and monitor usage. |
| **AI Provider** | **Google Gemini API** via official `google-genai` SDK + Pydantic structured outputs | Wrapped behind `backend/ai_services/providers/base.py` so providers can be swapped via environment config. Model configurable via `GEMINI_MODEL` (e.g., `gemini-2.5-flash`). |
| **Brand Assets** | `assests/` originals preserved; optimized WebP copies placed in `frontend/public/assets/` | Original PNGs total ~18 MB (`Logo.png`, `Herosection.png`, `LoginBackground.png`, each 2688×1512). Optimize to WebP in Stage 1/2. |

---

## 3. Monorepo Folder Structure

```text
KrickBuzz/
|-- frontend/
|   |-- app/
|   |-- components/
|   |-- hooks/
|   |-- services/
|   |-- lib/
|   |-- types/
|   |-- public/assets/
|   |   |-- branding/
|   |   |-- backgrounds/
|   |   |-- teams/
|   |   |-- players/
|   |   |-- decorative/
|   |-- styles/
|   |-- package.json
|-- backend/
|   |-- config/          # settings, urls, asgi, wsgi
|   |-- accounts/        # custom User (FAN/ADMIN), JWT auth
|   |-- teams/           # Team, TeamPlayer, provider sync
|   |-- players/         # Player directory & profiles
|   |-- matches/         # Match, Innings, Ball, scoring engine, simulator
|   |-- predictions/     # Over Prediction locking & scoring
|   |-- chat/            # ChatMessage, rate limit, moderation
|   |-- ai_services/     # Provider abstraction, Gemini client, fallback
|   |-- realtime/        # Channels consumer, routing, replay buffer
|   |-- manage.py
|   |-- requirements.txt
|-- assests/             # Original untouched user images
|-- ARCHITECTURE.md
|-- DEVELOPMENT_PROGRESS.md
|-- PERFORMANCE_TEST_REPORT.md  (Stage 14)
|-- AI_EVALUATION_REPORT.md     (Stage 12)
|-- GEMINI_IMAGE_PROMPTS.md     (Later stage)
|-- README.md                   (Stage 1/15)
|-- .env.example
|-- .gitignore
```

---

## 4. Database Architecture (PostgreSQL + Django ORM)

```mermaid
erDiagram
  User ||--o{ Prediction : submits
  User ||--o{ ChatMessage : posts
  Team ||--o{ TeamPlayer : has
  Player ||--o{ TeamPlayer : joins
  Team ||--o{ Match : plays_in
  Match ||--o{ Innings : contains
  Innings ||--o{ Ball : records
  Match ||--o{ Ball : tracks_seq
  Match ||--o{ Prediction : scores
  Match ||--o{ ChatMessage : hosts
```

### Key Integrity Constraints & Indexes
- **User (`accounts`):** `UNIQUE(email)`. Role enum `FAN` | `ADMIN`. Signup endpoint ignores any client-supplied role.
- **Team (`teams`) & Player (`players`):** `UNIQUE(external_id)` (nullable for seeded demo records) prevents duplicates during sync.
- **TeamPlayer (`teams`):** `UNIQUE(team, player, season)` supports historical squads.
- **Match (`matches`):** String PK `id` so the demo match is literally `"demo"`. Stores `simulator_running` flag & timestamps for restart recovery and admin control.
- **Innings (`matches`):** `UNIQUE(match, innings_number)`. Stores **`legal_balls` as an integer** (never float overs); display overs are computed via `divmod(legal_balls, 6)`.
- **Ball (`matches`):** `UNIQUE(match, seq)` + indexes on `(match, seq)` (replay) and `(match, innings, over_number)` (prediction scoring). Stores deterministic `fallback_commentary` separately from AI `commentary_text`.
- **Prediction (`predictions`):** `UNIQUE(user, match, innings, over_number)`. Locked server-side once any delivery for that over exists or begins. Exact bucket = 10 pts, adjacent bucket = 3 pts, other = 0 pts.
- **ChatMessage (`chat`):** Indexes on `(match, created_at)` and `(user, created_at)` for fast 5-messages-per-10-seconds enforcement.

---

## 5. Independent Simulator & Scoring Engine

- Executed as a persistent worker: `python manage.py run_simulator --match-id=demo`
- Completely decoupled from browser activity and HTTP request lifetimes.
- Admin endpoint `POST /api/matches/{id}/simulate` (`ADMIN` only) toggles `Match.simulator_running` in PostgreSQL.
- Generates ≥ 1 delivery every 3 seconds (default 2.5s) until stopped.
- Pure, UI-independent scoring engine (`matches/scoring.py`) covers: legal balls, wides (no legal ball advance), no-balls (no legal ball advance), byes, leg byes, singles/doubles/fours/sixes, wickets, run-outs, over completion, and innings transitions.
- On process restart, reads `MAX(seq)` and current `Innings` from PostgreSQL and resumes cleanly.

---

## 6. WebSocket Replay Algorithm (Zero-Gap & Idempotent)

Endpoint: `/ws?matchId=demo&since={seq}`

```mermaid
sequenceDiagram
  participant C as Client
  participant WS as Channels Consumer
  participant R as Redis Group
  participant DB as PostgreSQL

  C->>WS: Connect (?matchId=demo&since=10)
  WS->>R: group_add("match_demo") FIRST
  Note over WS: Set mode=REPLAYING, live_buffer=[]
  WS->>DB: SELECT * FROM ball WHERE match_id='demo' AND seq > 10 ORDER BY seq ASC
  Note over R,WS: Any live ball (e.g. seq=13) arriving now is appended to live_buffer
  DB-->>WS: Returns balls [11, 12]
  WS-->>C: Send seq=11, seq=12 (max_sent_seq=12)
  Note over WS: Drain live_buffer where seq > max_sent_seq, sorted ASC
  WS-->>C: Send seq=13 (max_sent_seq=13)
  Note over WS: Set mode=LIVE
  R-->>WS: Live ball seq=14
  WS-->>C: Send seq=14
  Note over C: Client ignores any seq <= lastProcessedSeq (Map keyed by seq)
```

### Planned WebSocket & Replay Test Matrix (Stage 9 & 14)
1. **Normal streaming:** Generate 20 sequential deliveries; confirm all persist and arrive with strictly increasing `seq` (`1..20`).
2. **Disconnect & replay:** Disconnect client at `seq=5`, generate balls `6..12`, reconnect with `since=5`; verify exact replay `[6,7,8,9,10,11,12]` with no gaps.
3. **Concurrent live event during replay:** Inject a live group event while the DB replay query is paused/in-flight; verify it is buffered and delivered in order after the DB batch without loss or duplication.
4. **Duplicate event suppression:** Send the same `seq` twice (both simulated in buffer overlap and client receipt); confirm client processes it once.
5. **Missing sequence number detection:** Simulate a gap (e.g. client has `10` and receives `12`); verify client triggers REST catch-up (`GET /api/matches/demo/balls?since=10`) or reconnects with `since=10` to fill the gap.
6. **Multi-client fan-out:** Verify multiple simultaneous clients receive identical ordered sequences within target latency (< 1s locally).
7. **Invalid/unauthenticated handling:** Verify malformed `matchId` or negative/non-numeric `since` is rejected cleanly without crashing the consumer.

---

## 7. AI Architecture & Failure Isolation

All AI features go through `backend/ai_services/providers/`:
- `base.py` — abstract interface (`generate_commentary`, `answer_match_question`, `moderate_message`).
- `gemini.py` — `google-genai` implementation with strict timeouts and low temperature.
- `fallback.py` — deterministic cricket commentary & safe fallback responses.

### Features
1. **Ball-by-ball commentary (async):** Triggered post-commit via background worker. Uses only exact persisted ball fields (batter, bowler, runs, extra, wicket). On failure/timeout, deterministic rule-based commentary remains live.
2. **Ask the Match (`POST /api/matches/{id}/ask`):** Fetches verified match state from PostgreSQL, injects it as structured JSON context, instructs Gemini to answer *only* from that context and admit when facts are unavailable, and resists prompt injection trying to override match facts.
3. **Chat moderation (`POST /api/matches/{id}/chat`):** Enforces auth + rate limit (5 msgs / 10s) first, then checks content via Gemini (with timeout) plus lightweight local safety rules. Abusive messages return **HTTP 422** and are never broadcast. Completely isolated from the ball delivery pipeline.

---

## 8. Deployment Platform Verification (Dec 26 Target)

| Platform | Persistent WebSockets | Background Simulator Worker | PostgreSQL / Redis | Key Trade-offs |
| --- | --- | --- | --- | --- |
| **Vercel (Frontend only)** | N/A (Next.js frontend) | No (serverless) | External | Ideal for **Next.js** frontend. Cannot run Django Channels or the simulator. |
| **Render Free** | Sleeps after 15 min idle (drops WS) | **No free worker** (paid ~$7/mo) | Free Postgres expires in 30 days | Not suitable for uninterrupted free demo + simulator. |
| **Railway Free ($5/mo credit)** | Supported (sleeps on outbound idle, but active WS/worker keeps it awake) | Supported (up to **3 services** per project on Free plan) | Using **Neon** + **Upstash** externally saves service slots! | **Best free/low-cost candidate for Django ASGI + Simulator worker**, though running 24/7 at 512 MB RAM per service burns the $5 credit quickly (~2–3 weeks for 2 services). Plan to monitor usage or use Hobby ($5/mo base + usage) during assessment judging window. |
| **Single VPS (Hetzner/DO)** | Full control | Full control (`systemd`/Supervisor) | Local or Neon/Upstash | Most predictable (~$4–$6/mo) if a credit-card VPS is preferred. |

**Planned deployment topology:**
- **Frontend:** Vercel (Next.js) — connected to GitHub `main`.
- **Backend Web + WebSocket:** Railway (Service 1: `daphne config.asgi:application`).
- **Simulator Worker:** Railway (Service 2: `python manage.py run_simulator --match-id=demo`).
- **Database:** Neon PostgreSQL (external).
- **Channel Layer:** Upstash Redis via TLS `rediss://` using `RedisPubSubChannelLayer` (external).

---

## 9. Assessment Walkthrough Anchors

These three mandatory questions will be refined with exact code paths and test evidence as Stages 7–14 complete:
1. **How does reconnecting replay missed balls?** → See Section 6 (group-join before DB query, in-flight buffer, `UNIQUE(match, seq)`, client idempotency + gap catch-up).
2. **How do you prevent AI from inventing statistics?** → See Section 7 (PostgreSQL snapshot injected verbatim, low-temperature grounded prompt, explicit "unavailable" behavior, deterministic fallback, 15+ question evaluation set in `AI_EVALUATION_REPORT.md`).
3. **What breaks first at 100,000 fans?** → Will be quantified after Stage 14 benchmarking; expected bottlenecks are single-ASGI-process WebSocket fan-out/memory, Neon/Postgres connection & read pressure on reconnect storms, Upstash Redis command/throughput limits, and single-region broadcast latency. Mitigations: horizontal ASGI scaling behind a load balancer, dedicated Redis cluster, read replicas + CDN caching for REST endpoints, jittered client reconnect backoff, and batched fan-out workers.
