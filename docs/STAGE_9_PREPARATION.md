# KRIKBUZZ LIVE — Stage 9 Preparation Guide & Interview Q&A

> **Assessment Weight:** Real-Time WebSockets & Replay = **20 / 100 points (highest single category)**.  
> **Mandatory Walkthrough Question 1** is answered directly from the actual code below.

---

## 1. Mandatory Walkthrough Question 1
### "How does reconnecting replay missed balls without losing or duplicating a ball generated mid-replay?"

**Exact answer backed by [backend/realtime/consumers.py](file:///f:/250445/KrickBuzz/backend/realtime/consumers.py) and [frontend/hooks/use-match-socket.ts](file:///f:/250445/KrickBuzz/frontend/hooks/use-match-socket.ts):**

1. **Client sends its cursor:** On every connect or reconnect, `useMatchSocket` connects to:
   `/ws?matchId=demo&since={lastProcessedSeq}`.
2. **Server joins the Channels group *FIRST*:** Inside `MatchStreamConsumer.connect()`, `self.replaying = True`, `self.live_buffer = []`, and `self.max_sent_seq = since`, **then** `await self.channel_layer.group_add(self.group_name, self.channel_name)` runs *before* the PostgreSQL query.
3. **In-flight live events are buffered:** While `await _get_balls_since(match_id, since)` executes against PostgreSQL (`ORDER BY seq ASC`), any new live ball published via `group_send` hits `ball_event()` and gets appended into `self.live_buffer` instead of racing out of order.
4. **DB batch replays first:** Every ball from PostgreSQL with `seq > self.max_sent_seq` is sent in ascending order, updating `self.max_sent_seq`.
5. **Buffer drains with deduplication:** `self.live_buffer` is sorted by `seq ASC` and drained; any overlap between the DB batch and the buffer (`seq <= self.max_sent_seq`) is **skipped**.
6. **Live streaming resumes:** `self.replaying = False`, a `{"type": "ready", "replayed": N, "last_seq": M}` control message is sent, and subsequent live events continue with `seq <= self.max_sent_seq` suppressed.
7. **Client double-safety:** On the browser side, `useMatchSocket` also ignores `seq <= lastSeqRef.current`, detects unexpected gaps (`seq > lastSeqRef.current + 1`) to trigger REST catch-up via `GET /api/matches/{id}/balls?since={lastSeq}`, and reconnects with **exponential backoff + random jitter** (500ms → 10s cap).

---

## 2. Key Files Implemented
- **Consumer:** [consumers.py](file:///f:/250445/KrickBuzz/backend/realtime/consumers.py) (`MatchStreamConsumer`)
- **Routing:** [routing.py](file:///f:/250445/KrickBuzz/backend/realtime/routing.py) (`re_path(r"^ws/?$", ...)`)
- **ASGI entrypoint:** [config/asgi.py](file:///f:/250445/KrickBuzz/backend/config/asgi.py) (`ProtocolTypeRouter`)
- **Frontend hook:** [use-match-socket.ts](file:///f:/250445/KrickBuzz/frontend/hooks/use-match-socket.ts)
- **Live UI integration:** [match-centre.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/match-centre.tsx) (WS status badge + offline-only safety poll)
- **Automated tests:** [realtime/tests.py](file:///f:/250445/KrickBuzz/backend/realtime/tests.py) (**6/6 passed in 6.3s**)

---

## 3. Verified Automated Test Evidence (`realtime.tests`)
1. `test_stream_20_deliveries_in_strictly_increasing_sequence` — **OK** (`[1..20]`)
2. `test_multiple_clients_receive_identical_ordered_events_under_1s` — **OK** (2 simultaneous clients, `< 1000ms` latency)
3. `test_disconnect_and_reconnect_replays_all_missed_balls_without_duplicates` — **OK** (disconnect at `5`, balls `6..12` generated, reconnect `since=5` replayed `[6..12]`, live `13` continued)
4. `test_duplicate_event_suppression` — **OK** (duplicate `seq=1` injected directly into channel layer dropped cleanly)
5. `test_live_event_buffered_during_replay_prevents_gap_and_duplicate` — **OK** (concurrent `seq=2` overlap deduped & `seq=3` delivered after DB `[1, 2]`)
6. `test_invalid_params_and_tokens_rejected` — **OK** (missing `matchId`, negative `since`, unknown match, invalid JWT rejected; valid JWT accepted)

---

## 4. Interview Q&A (Stage 9)

**Q1. Why is Redis Pub/Sub alone NOT enough for guaranteed replay?**  
Redis Pub/Sub is fire-and-forget — if a fan drops offline for 10 seconds, Redis discards those messages for that socket. PostgreSQL persists every ball with `UNIQUE(match, seq)`, making replay lossless even across server restarts.

**Q2. What happens if you run `manage.py runserver` and `manage.py run_simulator` without `REDIS_URL`?**  
`InMemoryChannelLayer` lives inside one process's RAM, so the simulator process cannot reach WebSocket clients attached to `runserver`. Setting `REDIS_URL` (Upstash `rediss://...` with `RedisPubSubChannelLayer`) bridges both processes cleanly.

**Q3. Why add random jitter to the frontend's exponential backoff?**  
If a server restarts and 10,000 clients all reconnect at exactly `1000ms`, `2000ms`, `4000ms`, they create a **thundering-herd spike**. Random jitter spreads reconnect load evenly.

**Q4. Why didn't we wrap `URLRouter` in `AllowedHostsOriginValidator`?**  
Many automated WebSocket test harnesses and CLI clients (e.g., Python `websockets`, `wscat`) omit the browser `Origin` header, which `AllowedHostsOriginValidator` rejects with `403`. We validate `matchId`, `since`, and optional JWT inside `connect()` instead.

**Q5. Why keep a 3-second REST fallback poll ONLY when `wsStatus === "offline"`?**  
Zero extra HTTP polling happens while the WebSocket is healthy — yet if a corporate firewall blocks `ws://`, fans still receive updates gracefully via `GET /api/matches/{id}/balls?since={lastSeq}`.

**Q6. What happens if a single ball is delivered via `group_send` twice (at-least-once delivery)?**  
Both the server consumer (`seq <= self.max_sent_seq`) and the frontend hook (`incomingSeq <= lastSeqRef.current`) + `Set` merge in `MatchCentre` are **idempotent**, dropping duplicates cleanly.
