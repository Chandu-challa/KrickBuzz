# KRIKBUZZ LIVE — Stage 10 & Stage 11 Preparation Guide & Interview Q&A

> **Assessment Weights:**  
> - **Stage 10 (Predictions & Leaderboard):** **15 / 100 pts**  
> - **Stage 11 (Fan Chat & Moderation):** **10 / 100 pts**

---

## 1. Quick Walkthrough Pitch (60 Seconds)

> "In Stage 10, authenticated fans submit run-bucket predictions (`0-5`, `6-10`, `11+`) for upcoming overs. The backend locks the `Match` row inside `transaction.atomic()` with `select_for_update()`, rejects late submissions once *any* delivery (even a wide) exists for that over (`400`), prevents duplicates via both DB `UNIQUE(user, match, innings, over_number)` and `409 Conflict`, and scores completed overs automatically inside `record_delivery()` — summing legal balls **and** all extras — awarding 10 points exact, 3 adjacent, 0 opposite, then pushing live leaderboard updates over Django Channels post-commit. In Stage 11, fan chat enforces **5 messages per user in 10 seconds (`HTTP 429`)**, moderates every post before publication (returning **`HTTP 422`** for abusive text, saving `REJECTED` for audit, and **never broadcasting rejected messages**), and keeps moderation strictly isolated from the live ball delivery pipeline."

---

## 2. Key Files Implemented
- **Predictions Backend:** [services.py](file:///f:/250445/KrickBuzz/backend/predictions/services.py), [serializers.py](file:///f:/250445/KrickBuzz/backend/predictions/serializers.py), [views.py](file:///f:/250445/KrickBuzz/backend/predictions/views.py), [tests.py](file:///f:/250445/KrickBuzz/backend/predictions/tests.py)
- **Chat & Moderation Backend:** [moderation.py](file:///f:/250445/KrickBuzz/backend/chat/moderation.py), [services.py](file:///f:/250445/KrickBuzz/backend/chat/services.py), [serializers.py](file:///f:/250445/KrickBuzz/backend/chat/serializers.py), [views.py](file:///f:/250445/KrickBuzz/backend/chat/views.py), [tests.py](file:///f:/250445/KrickBuzz/backend/chat/tests.py)
- **Integration Hooks:** [matches/services.py](file:///f:/250445/KrickBuzz/backend/matches/services.py) (`score_completed_over` + post-commit leaderboard broadcast), [realtime/broadcast.py](file:///f:/250445/KrickBuzz/backend/realtime/broadcast.py) (`broadcast_match_event`), [matches/urls.py](file:///f:/250445/KrickBuzz/backend/matches/urls.py)
- **Frontend UI:** [types/social.ts](file:///f:/250445/KrickBuzz/frontend/types/social.ts), [services/social.ts](file:///f:/250445/KrickBuzz/frontend/services/social.ts), [predictions-panel.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/predictions-panel.tsx), [leaderboard-panel.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/leaderboard-panel.tsx), [chat-panel.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/chat-panel.tsx), [use-match-socket.ts](file:///f:/250445/KrickBuzz/frontend/hooks/use-match-socket.ts), [match-centre.tsx](file:///f:/250445/KrickBuzz/frontend/components/matches/match-centre.tsx)

---

## 3. Interview Q&A (Stages 10 & 11)

**Q1. What if a fan tries to predict Over 1 right after a wide ball (when `legal_balls` is still `0`)?**  
Checking `legal_balls == 0` alone would have been a subtle cricket bug! Instead, `submit_prediction()` checks `Ball.objects.filter(match=match, innings=target_inn, over_number=over_number).exists()`, so **even an illegal first delivery (wide/no-ball)** immediately locks Over 1.

**Q2. How do you guarantee a fan cannot submit two predictions for the same over under rapid double-click?**  
Both `Match.objects.select_for_update()` locking + `.exists()` check AND the PostgreSQL `UNIQUE(user, match, innings, over_number)` constraint catching `IntegrityError` → clean `HTTP 409 Conflict`.

**Q3. Are extras (wides, no-balls, byes, leg-byes) included when scoring over predictions?**  
Yes! `score_completed_over()` runs `Sum("total_runs")` across **all** `Ball` rows for `(match, innings, over_number)`, matching real cricket team scoring. Tested directly with a wide + four + two singles + three dots = 7 runs → `"6-10"`!

**Q4. Why return `HTTP 422 Unprocessable Entity` for abusive chat messages instead of `400` or `200`?**  
It matches the exact assessment contract and communicates cleanly that the JSON syntax was valid (`text` string present), while the **content itself failed semantic moderation rules**. Rejected messages are saved as `REJECTED` for audit, excluded from `GET /chat`, and **never** passed to `broadcast_match_event()`.

**Q5. How does the 5-messages-in-10-seconds rate limit stay fast?**  
It counts `ChatMessage.objects.filter(user=user, created_at__gte=now - 10s, moderation_status=APPROVED).count()` backed by the composite `(user, created_at)` index created in Stage 4, returning `HTTP 429 Too Many Requests` on the 6th message.

**Q6. Why keep chat moderation completely independent from the ball delivery pipeline?**  
So a chat spam burst or slow external AI moderation call can never delay or fail real-time ball broadcasting! Also, `moderate_chat_message()` wraps the optional AI callback in `try/except` so an AI timeout falls back safely to the deterministic local filter instead of returning `500`.

**Q7. How does the Leaderboard UI animate smoothly when rankings change?**  
Each leaderboard row renders inside `<motion.div layout transition={{ type: "spring", ... }}>` keyed by `user_id`, paired with `AnimatedCounter` on points (respecting `prefers-reduced-motion`).
