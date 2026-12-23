# KRIKBUZZ LIVE — Stage 6 Preparation Guide & Interview Q&A

> **Purpose:** Walkthrough & interview prep for **Stage 6 (External Team & Player Directory Integration)**.  
> **Scope reminder:** External APIs (`cricketdata.org`) populate **only** the team/player directory — they never drive the live `demo` match simulator.

---

## 1. Quick Walkthrough Pitch (45 Seconds)

> "Before writing code, I checked CricketData.org's live documentation: their free tier allows **100 hits/day** with 25-record offset pagination via `api.cricapi.com/v1`. To protect that quota and avoid exposing API keys in the browser, Next.js never calls the external provider directly. Instead, I created a swappable provider interface (`CricketDirectoryProvider`), a `CricketDataProvider` adapter, an idempotent PostgreSQL upsert service (`update_or_create(external_id=...)`), an ADMIN-only `POST /api/teams/sync` endpoint, and a `seed_directory` command populating our 5 original clubs and fictional demo squads with zero fabricated career stats. Public browsing hits PostgreSQL with search, filters, and pagination."

---

## 2. Verified CricketData.org Facts (Checked 2026-12-22)

- **Base URL:** `https://api.cricapi.com/v1`
- **Free tier:** Lifetime Free — **100 hits/day** (25 items/page via `offset`)
- **Endpoints integrated:**
  - `GET /v1/players?apikey=...&offset=...&search=...`
  - `GET /v1/series_squad?apikey=...&id=...`
- **Graceful handling:** Missing optional fields (`img`, `playerImg`, `battingStyle`, `bowlingStyle`, `role`) stay blank and **never overwrite existing non-empty values** during partial re-syncs.

---

## 3. Key Files Implemented
- **Provider interface:** [base.py](file:///f:/250445/KrickBuzz/backend/teams/providers/base.py) (`NormalizedPlayer`, `NormalizedTeam`, `CricketDirectoryProvider`, `ProviderNotConfiguredError`)
- **CricketData adapter:** [cricketdata.py](file:///f:/250445/KrickBuzz/backend/teams/providers/cricketdata.py) (stdlib `urllib.request`, 10s timeout, strict JSON validation)
- **Sync service:** [services.py](file:///f:/250445/KrickBuzz/backend/teams/services.py) (`@transaction.atomic`, `update_or_create(external_id=...)`)
- **Seed command:** [seed_directory.py](file:///f:/250445/KrickBuzz/backend/teams/management/commands/seed_directory.py) (5 original clubs + fictional demo squads, idempotent)
- **APIs:** [teams/views.py](file:///f:/250445/KrickBuzz/backend/teams/views.py), [players/views.py](file:///f:/250445/KrickBuzz/backend/players/views.py), [core/pagination.py](file:///f:/250445/KrickBuzz/backend/core/pagination.py)
- **Tests:** [teams/tests.py](file:///f:/250445/KrickBuzz/backend/teams/tests.py) (6 tests covering idempotent sync, missing key `503`, RBAC `401`/`403`/`200`, search/filter/pagination/detail)
- **Frontend:** `/teams`, `/teams/[id]`, `/players`, `/players/[id]` via [services/directory.ts](file:///f:/250445/KrickBuzz/frontend/services/directory.ts)

---

## 4. Interview Q&A (Stage 6)

**Q1. Why never call CricketData.org directly from Next.js when a user opens `/teams`?**  
Two reasons: (1) exposing `CRICKET_API_KEY` in browser JS leaks credentials immediately; (2) the free tier allows only 100 hits/day — 100 page loads would exhaust the quota. Syncing into PostgreSQL once via an ADMIN endpoint serves unlimited reads fast and reliably.

**Q2. How do you prevent duplicate teams or players when sync runs multiple times?**  
Every provider record keeps its `external_id` with a `UNIQUE` database constraint. The sync service uses `update_or_create(external_id=...)` inside `transaction.atomic()`, and `TeamPlayer` uses `get_or_create(team, player, season)`.

**Q3. Why wrap the provider behind `CricketDirectoryProvider` (ABC)?**  
Dependency inversion: switching from CricketData.org to another API later requires adding only one new adapter class without touching views, serializers, database models, or frontend components.

**Q4. How do you handle missing images or career stats?**  
Never fabricate them. Empty `image_url` renders a crisp initials/icon fallback, and player detail pages explicitly note that career stats appear only when supplied by a verified source.

**Q5. What happens if `CRICKET_API_KEY` is missing when an admin calls `POST /api/teams/sync`?**  
`CricketDataProvider` raises `ProviderNotConfiguredError`, and `TeamSyncView` returns an honest **HTTP `503 Service Unavailable`** with a clear message instead of crashing with a `500`.

**Q6. Why did you keep `seed_directory` idempotent?**  
So running `manage.py seed_directory` twice (e.g., on fresh staging or CI restarts) updates records cleanly and never creates duplicate clubs or players.

**Q7. Why use `prefetch_related("squad_entries__player")` on `TeamDetailView`?**  
Prevents the **N+1 query problem**: fetching a 15-player squad executes ~2 queries instead of 16 separate SELECTs.

**Q8. Why return `HTTP 401` vs `403` vs `503` on `POST /api/teams/sync`?**  
`401` = unauthenticated, `403` = signed in as `FAN` (`ADMIN` required), `503` = valid admin request, but external provider key isn't configured yet, `502` = upstream provider failed/timed out.
