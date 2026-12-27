# FUNCTIONAL_AUDIT_REPORT.md — KRIKBUZZ LIVE (Master Audit)

**Date:** 2026-12-27  
**Audited Commit / State:** Local workspace (`D:\KrickBuzz`) + Live Production (`https://krickbuzz-production.up.railway.app`)  
**Rule:** Every status reflects verified runtime/test evidence. Nothing is fabricated.

---

## 1. Live Production API Audit (`https://krickbuzz-production.up.railway.app`)

| Method | Endpoint | Auth | Observed Status | Evidence | Classification |
|---|---|---|---|---|---|
| `GET` | `/api/health` | Public | HTTP `200` | `{"status":"ok"}` | **PASS** |
| `GET` | `/api/matches` | Public | HTTP `200` | `count=21`, `completed=3`, `live=1`, `upcoming=17` | **PASS** |
| `GET` | `/api/matches/demo` | Public | HTTP `200` | `status=LIVE`, `sim=True`, `inn=206/207`, `last_seq=25927 -> 25957` | **PASS** |
| `GET` | `/api/matches/demo/balls?since=25860` | Public | HTTP `200` | `returned=67`, `first_seq=25861`, `last_seq=25927` (exact contiguous replay) | **PASS** |
| `GET` | `/api/matches/demo/leaderboard` | Public | HTTP `200` | `rows=1` | **PASS** |
| `GET` | `/api/matches/demo/chat` | Public | HTTP `200` | `messages=2` | **PASS** |
| `GET` | `/api/matches/standings` | Public | HTTP `200` | `len=3172` bytes | **PASS** |
| `GET` | `/api/teams` | Public | HTTP `200` | `len=994` bytes | **PASS** |
| `GET` | `/api/players` | Public | HTTP `200` | `len=2176` bytes | **PASS** |
| `POST` | `/api/matches/demo/ask` | Public | HTTP `200` | 6/6 live questions answered accurately via `grounded_fallback` (zero hallucinations) | **PASS** (fallback) / **PARTIAL** (live Gemini key invalid) |
| `GET` | `/api/auth/me` | Unauth | HTTP `401` | `Authentication credentials were not provided.` | **PASS** |
| `GET` | `/api/auth/admin-check` | Unauth | HTTP `401` | `Authentication credentials were not provided.` | **PASS** |
| `POST` | `/api/matches/demo/simulate` | Unauth | HTTP `401` | `Authentication credentials were not provided.` | **PASS** |
| `POST` | `/api/matches/demo/predictions` | Unauth | HTTP `401` | `Authentication credentials were not provided.` | **PASS** |
| `POST` | `/api/matches/demo/chat` | Unauth | HTTP `401` | `Authentication credentials were not provided.` | **PASS** |
| `POST` | `/api/matches/demo/predictions/milestones` | Auth | Not yet deployed | New in local workspace; verified by Django test suite | **PASS (local)** / **NOT DEPLOYED** |
| `GET` | `/api/predictions/me` | Auth | Not yet deployed | New in local workspace; verified by Django test suite (`401` unauth, user-isolated `200`) | **PASS (local)** / **NOT DEPLOYED** |

> Live authenticated write tests (`POST login`, `POST predictions`, `POST chat`, `POST simulate`) against **production** were intentionally NOT executed to avoid mutating live data or exposing credentials. Those flows are verified by the automated Django test suite (**70/70 passed**).

---

## 2. Live Simulator Observation (Production)

- `T=0s`: `seq=25955`, `innings=207`, `score=40/0 (4.1)`, `simulator_running=True`
- `T=10s`: `seq=25957`, `innings=207`, `score=42/0 (4.3)`, `simulator_running=True`
- **Observed cadence:** `2` deliveries in `10s` (~1 ball every `5s` end-to-end).
- **Finding (P2):** Target is >= 1 ball every `3s`. Verify Railway Simulator worker `--interval` flag (recommend `2.0`–`2.5s`) and DB round-trip latency to Neon.

---

## 3. Mandatory Requirements & Feature Audit

| ID | Area | Status | Evidence |
|---|---|---|---|
| **M1** | Auth & Roles (`FAN`/`ADMIN`) | **PASS** | SimpleJWT, forced `FAN` on signup, `409` dup email, server-side `IsAdminRole`, live `401` on unauth protected endpoints |
| **M2** | Live Feed & Data Model | **PASS** | Atomic `select_for_update()` scoring, `UNIQUE(match, seq)`, legal vs wide/no-ball/bye/leg-bye/run-out, `overs_display` from integer `legal_balls`, 20-over past matches fixed locally |
| **M3** | Realtime WebSockets & Replay | **PASS** | `/ws?matchId=...&since=...`, group-add-before-DB-query buffer, dedupe, jittered backoff + REST catch-up; `10/50` clients `0%` loss in `PERFORMANCE_TEST_REPORT.md`, live `balls?since=25860` returned exact `25861..25927` |
| **M4** | Predictions & Leaderboard | **PASS (after local fix)** | Fixed P0 stale `nextOpen={innings:1, over:1}` bug seen in screenshot (`Innings 206` / `"Innings 1 is already closed."`); added strict past-over rejection, over picker, **6/10/15/20-over Milestone Predictions**, `actual_runs`/`actual_bucket` storage, and `/profile` cross-match history |
| **M5** | Fan Chat & Moderation | **PASS** | Match-scoped WS chat, `5 msgs/10s` rate limit (`429`), local safety filter + Gemini hook (`422` reject, never broadcast); tested in Django suite |
| **M6** | AI Features | **PARTIAL** | Grounded `Ask the Match` returns **0% hallucinations** (`21/21` fallback matrix + `6/6` live prod checks); **however**, `GEMINI_API_KEY` returned **`401 UNAUTHENTICATED (ACCESS_TOKEN_TYPE_UNSUPPORTED)`** during local tests, causing fallback mode |
| **Demo** | Always-Live `demo` Match | **PASS (minor cadence note)** | Running continuously at `seq=25957`, `inn=207`; ~5s observed cadence vs 3s target |

---

## 4. Verification Run Summary (2026-12-27)

- **Backend Django Migration:** `predictions.0003_prediction_actual_bucket_prediction_actual_runs_and_more` applied cleanly.
- **Backend Automated Test Suite:** `70 / 70 passed` (`86.23s`, `System check identified no issues`).
- **Local 20-Over Past Completed Matches Re-seed (`USE_SQLITE_FOR_DEV=1`):**
  - `fixture-br-df`: Bengal Roar `191/4 (20.0)` vs Deccan Falcons `193/6 (18.4)` → Deccan Falcons won by 4 wickets
  - `fixture-kc-br`: Kalinga Cobras `179/6 (20.0)` vs Bengal Roar `179/5 (20.0)` → Match tied
  - `fixture-ws-hp`: Western Stallions `189/7 (20.0)` vs Himalayan Panthers `182/10 (19.5)` → Western Stallions won by 7 runs
- **Frontend Verification:** `npm run lint` (`0` errors), `npx tsc --noEmit` (`0` errors), `npm run build` (`15/15` routes compiled, including `/matches/live` and `/profile`).
- **Automated Playwright Browser Screenshots:** **NOT TESTED** in this CLI session (no headless Playwright browser executed; no fake screenshots created).
