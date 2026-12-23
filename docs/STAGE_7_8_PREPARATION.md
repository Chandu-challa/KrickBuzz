# KRIKBUZZ LIVE — Stage 7 & Stage 8 Preparation Guide & Interview Q&A

> **Purpose:** Walkthrough & interview prep for **Stage 7 (Cricket Scoring Engine & `demo` Simulator)** and **Stage 8 (Match APIs & Live Scoreboard UI)**.

---

## 1. Quick Walkthrough Pitch (60 Seconds)

> "I separated cricket rules completely from Django views and React UI inside a pure scoring engine (`matches/scoring.py`) that tracks integer `legal_balls` (never float overs), enforces exact wide/no-ball/bye/leg-bye/wicket/run-out rules, and computes overs and CRR deterministically. The persistent simulator runs as an independent backend command (`manage.py run_simulator --match-id=demo`) reading `Match.simulator_running` from PostgreSQL every tick — completely independent of open browser tabs. Every delivery writes atomically inside `transaction.atomic()` with `select_for_update()`, guaranteeing strictly increasing `seq` numbers even across innings rollovers, and invokes the Channels broadcast hook strictly inside `transaction.on_commit(...)`. On the frontend, `/matches` discovers fixtures and `/matches/demo` delivers a CREX-inspired live scoreboard with ball outcome bubbles, computed batting/bowling scorecards, tabs, and ADMIN simulator controls."

---

## 2. Key Files Implemented
- **Pure scoring engine:** [scoring.py](file:///f:/250445/KrickBuzz/backend/matches/scoring.py) (`DeliveryOutcome`, `apply_delivery`, `format_overs`, `compute_run_rate`, `build_fallback_commentary`, `generate_random_delivery`)
- **Broadcast hook:** [realtime/broadcast.py](file:///f:/250445/KrickBuzz/backend/realtime/broadcast.py) (canonical `serialize_ball_event` + post-commit `broadcast_ball_event`)
- **Atomic persistence & stats:** [services.py](file:///f:/250445/KrickBuzz/backend/matches/services.py) (`ensure_demo_match`, `record_delivery`, `compute_innings_stats`)
- **Simulator commands:** [seed_demo_match.py](file:///f:/250445/KrickBuzz/backend/matches/management/commands/seed_demo_match.py), [run_simulator.py](file:///f:/250445/KrickBuzz/backend/matches/management/commands/run_simulator.py)
- **REST APIs:** [matches/views.py](file:///f:/250445/KrickBuzz/backend/matches/views.py) (`GET /api/matches`, `GET /api/matches/{id}`, `GET /api/matches/{id}/balls?since={seq}`, ADMIN `POST /api/matches/{id}/simulate`)
- **Tests:** [test_scoring_and_api.py](file:///f:/250445/KrickBuzz/backend/matches/test_scoring_and_api.py) (10 tests)
- **Frontend UI:** `/matches` ([matches-hub.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/matches-hub.tsx)), `/matches/[id]` ([match-centre.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/match-centre.tsx))

---

## 3. Interview Q&A (Stages 7 & 8)

**Q1. Why run `broadcast_ball_event(ball)` inside `transaction.on_commit(...)` instead of right after `Ball.objects.create()`?**  
If the DB transaction later fails or rolls back (e.g., an error updating `Innings`), clients would receive a phantom ball that never existed in PostgreSQL! `on_commit` guarantees unpersisted deliveries are **never** broadcast.

**Q2. Why use `select_for_update()` on `Match` and `Innings` inside `record_delivery()`?**  
Prevents race conditions if an admin clicks `Bowl 1 Ball (Step)` at the exact millisecond the background simulator ticks — both serialize cleanly so `seq`, `total_runs`, and `legal_balls` stay 100% consistent.

**Q3. How do wides and no-balls affect overs, run rate, and batter balls faced?**  
Neither wide nor no-ball advances `legal_balls` or triggers over completion. Both add runs to `total_runs` (increasing CRR). Wides do **not** count as a ball faced by the batter; byes/leg-byes do **not** count against the bowler's conceded runs; run-outs do **not** credit the bowler with a wicket.

**Q4. How does the continuous simulator keep `seq` strictly increasing across multiple innings?**  
When an innings completes in continuous demo mode, `record_delivery()` never deletes balls or resets `seq` to 1 — it increments `current_innings_number` and creates a new `Innings` row while continuing `MAX(seq) + 1`. Historical replay stays lossless forever.

**Q5. Why control the simulator via a DB flag (`simulator_running`) instead of keeping an HTTP request open?**  
HTTP requests time out and die when browsers close or deploy pods restart. Reading `simulator_running` in PostgreSQL lets the independent `run_simulator` worker run forever, pause/resume cleanly via ADMIN API, and recover automatically on restarts.

**Q6. Why return `{ "balls": [...] }` from `GET /api/matches/{id}/balls?since={seq}` sorted ascending?**  
Satisfies the exact assessment contract and lets clients merge missed deliveries strictly in chronological order (`seq > lastProcessedSeq`) with a `Set` check to eliminate duplicates.

**Q7. Why is the current Match Centre polling every 2.5s in Stage 8?**  
Stage 8 proves the REST replay endpoint (`?since={seq}`) and UI work end-to-end before Stage 9 adds real-time Django Channels WebSockets for sub-second push + zero-gap reconnect replay.
