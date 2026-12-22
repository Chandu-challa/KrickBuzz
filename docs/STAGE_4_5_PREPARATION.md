# KRIKBUZZ LIVE — Stage 4 & Stage 5 Preparation Guide & Interview Q&A

> **Purpose:** Complete study & walkthrough guide for **Stage 4 (Database Architecture)** and **Stage 5 (Authentication Backend)**.  
> **Rule:** Every claim reflects the **actual implemented code**. Simulator logic, WebSockets, Predictions API, Chat API, and AI live in Stages 7–12.

---

## 1. Quick Walkthrough Pitch (60 Seconds)

> "In Stage 4, I modeled the entire cricket platform in Django ORM for PostgreSQL with database-level integrity constraints: a custom email-based `User` model with `FAN`/`ADMIN` roles, `Team`, `Player`, `TeamPlayer` (with season uniqueness for squad history), `Match` (string PK so the demo match is literally `'demo'`), `Innings` (storing `legal_balls` as an integer — never float overs), `Ball` (with `UNIQUE(match, seq)` and a `total_runs = batter_runs + extras_runs` check constraint), `Prediction` (one per user/match/innings/over), and `ChatMessage` (indexed for rate limiting). In Stage 5, I added SimpleJWT authentication with a default-deny DRF policy, `POST /api/auth/signup` (always forcing `role=FAN` server-side and returning `409` on duplicate emails), `POST /api/auth/login`, `GET /api/auth/me`, and `IsAdminRole` RBAC protection, verified with 22 automated backend tests and wired cleanly to the Next.js Login and Register forms."

---

## 2. Stage 4 — Database Models & Constraints Walkthrough

| Model | File | Critical Constraints & Indexes | Why It Matters |
| --- | --- | --- | --- |
| **`User`** | [accounts/models.py](file:///f:/250445/KrickBuzz/backend/accounts/models.py) | `UNIQUE(email)`, lowercase normalization in `save()` & manager, indexes on `email`, `role` | Prevents `Fan@x.com` vs `fan@x.com` duplicates and supports fast role lookups. |
| **`Team`** | [teams/models.py](file:///f:/250445/KrickBuzz/backend/teams/models.py) | `UNIQUE(external_id)` (nullable), indexes on `name`, `country` | Safe external API upserts without duplicates while allowing seeded/demo teams. |
| **`TeamPlayer`** | [teams/models.py](file:///f:/250445/KrickBuzz/backend/teams/models.py) | `UNIQUE(team, player, season)`, index on `(team, season)` | Allows a player to belong to different teams across seasons without losing history. |
| **`Player`** | [players/models.py](file:///f:/250445/KrickBuzz/backend/players/models.py) | `UNIQUE(external_id)` (nullable), indexes on `name`, `role`, `country` | Fast directory search & filtering with idempotent sync. |
| **`Match`** | [matches/models.py](file:///f:/250445/KrickBuzz/backend/matches/models.py) | String PK `id` (`"demo"`), `CheckConstraint(team_a != team_b)`, `simulator_running` flag | Satisfies exact `/api/matches/demo/...` & `?matchId=demo`; prevents invalid self-matches; supports restart recovery. |
| **`Innings`** | [matches/models.py](file:///f:/250445/KrickBuzz/backend/matches/models.py) | `UNIQUE(match, innings_number)`, `wickets <= 10`, `batting_team != bowling_team`, integer `legal_balls` | **Never stores float overs** — `4.5 + 0.1` in floats is broken; `divmod(legal_balls, 6)` is exact. |
| **`Ball`** | [matches/models.py](file:///f:/250445/KrickBuzz/backend/matches/models.py) | `UNIQUE(match, seq)`, `total_runs == batter_runs + extras_runs`, indexes `(match, seq)` and `(match, innings, over_number)` | Guarantees ordered replay with zero duplicate sequences and fast per-over scoring. |
| **`Prediction`** | [predictions/models.py](file:///f:/250445/KrickBuzz/backend/predictions/models.py) | `UNIQUE(user, match, innings, over_number)`, indexes `(match, user)` & `(match, innings, over_number)` | Database guarantees one prediction per user per over even under concurrent double-click race conditions. |
| **`ChatMessage`** | [chat/models.py](file:///f:/250445/KrickBuzz/backend/chat/models.py) | `moderation_status` (`APPROVED`/`REJECTED`), indexes `(match, created_at)` & `(user, created_at)` | Fast chat history queries and 5-messages-in-10-seconds rate limit checks. |

### Subtle Design Win: `Ball.batter_name` & `Ball.bowler_name`
Even though `Ball` has nullable foreign keys (`SET_NULL`) to `Player`, it also stores snapshot strings (`batter_name`, `bowler_name`) so historical ball-by-ball commentary stays intact even if a player record is updated or removed.

---

## 3. Stage 5 — Authentication & RBAC Walkthrough

- **[config/settings.py](file:///f:/250445/KrickBuzz/backend/config/settings.py)**
  - `AUTH_USER_MODEL = "accounts.User"`
  - `DEFAULT_AUTHENTICATION_CLASSES`: `JWTAuthentication` (SimpleJWT `5.5.1`)
  - **`DEFAULT_PERMISSION_CLASSES`: `IsAuthenticated` (default-deny posture!)** — new endpoints are automatically locked unless explicitly decorated with `AllowAny`.
  - `ACCESS_TOKEN_LIFETIME = 2 hours`, `REFRESH_TOKEN_LIFETIME = 7 days`, `Bearer` header type.
- **[accounts/serializers.py](file:///f:/250445/KrickBuzz/backend/accounts/serializers.py)**
  - `UserSerializer`: strictly exposes `id`, `email`, `name`, `role`, `created_at` (never `password`).
  - `SignupSerializer`: explicitly ignores any client-supplied `role`/`is_staff`/`is_superuser`, runs Django `validate_password()`, and forces `User.Role.FAN`.
  - `LoginSerializer`: lowercases email before calling Django's `authenticate()`.
- **[accounts/views.py](file:///f:/250445/KrickBuzz/backend/accounts/views.py)**
  - `POST /api/auth/signup` (`AllowAny`) → `201 Created` `{ token, refresh, user }`, or `409 Conflict` for duplicate email (with `IntegrityError` race-condition catch!).
  - `POST /api/auth/login` (`AllowAny`) → `200 OK` `{ token, refresh, user }`, or `401 Unauthorized` on invalid creds.
  - `GET /api/auth/me` (`IsAuthenticated`) → returns `{ user }`.
  - `GET /api/auth/admin-check` (`IsAdminRole`) → `401` unauthenticated, `403` for `FAN`, `200` for `ADMIN`.
- **[accounts/permissions.py](file:///f:/250445/KrickBuzz/backend/accounts/permissions.py)**
  - `IsAdminRole` checks `request.user.role == User.Role.ADMIN` straight from the authenticated DB user — never from client payloads or JWT claims alone.
- **Frontend wiring:** [lib/auth-storage.ts](file:///f:/250445/KrickBuzz/frontend/lib/auth-storage.ts) (`useSyncExternalStore`-ready session store), [services/auth.ts](file:///f:/250445/KrickBuzz/frontend/services/auth.ts) (`formatAuthError()` for DRF error shapes), [login-form.tsx](file:///f:/250445/KrickBuzz/frontend/components/auth/login-form.tsx), and [register-form.tsx](file:///f:/250445/KrickBuzz/frontend/components/auth/register-form.tsx).

---

## 4. Deep Interview Q&A (18 Questions — Stages 4 & 5)

**Q1. Why never store cricket overs as a float like `4.5`?**  
Overs are base-6 (`4.5` → 29 balls; next legal ball is `5.0`, NOT `4.6`). Floats also introduce rounding bugs (`0.1 + 0.2 = 0.30000000000000004`). Storing `legal_balls` as `PositiveIntegerField` makes run rate `(total_runs * 6) / legal_balls` exact, and `divmod(legal_balls, 6)` produces `"4.5"` only for display.

**Q2. Why put `UNIQUE(match, seq)` on `Ball` when Python code already increments `seq`?**  
Application checks can race if two processes write simultaneously or a command restarts mid-flight. A PostgreSQL unique constraint is an unbreakable last line of defense guaranteeing two balls can never share a sequence number.

**Q3. Why catch `IntegrityError` inside `SignupView` even after checking `User.objects.filter(email=email).exists()`?**  
Classic TOCTOU (Time-of-Check to Time-of-Use) race condition: two concurrent signup requests with the same email can both pass `.exists()` before either inserts. Catching `IntegrityError` turns the DB uniqueness violation cleanly into HTTP `409 Conflict` instead of a `500`.

**Q4. How do you prevent privilege escalation during signup?**  
Two layers: `SignupSerializer` doesn't include `role`, `is_staff`, or `is_superuser` in its fields, AND `create()` explicitly passes `role=User.Role.FAN`. `UserManager.create_user()` also defaults `is_staff=False` and `is_superuser=False`. Tested directly in `test_signup_ignores_client_supplied_admin_role`.

**Q5. Why use `DEFAULT_PERMISSION_CLASSES = [IsAuthenticated]` instead of `AllowAny`?**  
Security by default (default-deny). If a developer forgets to add a permission class on a new admin or prediction endpoint, it fails closed (`401`) instead of leaking data publicly.

**Q6. What is the difference between HTTP `401 Unauthorized` and `403 Forbidden`?**  
`401` means *"we don't know who you are"* (missing/invalid/expired JWT). `403` means *"we know who you are (`FAN`), but you don't have permission (`ADMIN` required)"*. Verified in `test_admin_endpoint_blocks_unauthenticated_and_fan_allows_admin`.

**Q7. Why use `on_delete=models.PROTECT` on `Match.team_a` / `team_b`, but `CASCADE` on `Ball.match`?**  
Deleting a `Team` referenced by historical matches would corrupt scoreboards, so `PROTECT` blocks accidental deletion. Conversely, `Ball` and `Innings` only exist within a `Match`, so deleting a match cleans up its children.

**Q8. Why does `TeamPlayer` include a `season` column in its unique constraint?**  
Cricket players transfer between squads across seasons. `UNIQUE(team, player, season)` prevents duplicate roster entries within the same season while preserving past seasons' squad memberships.

**Q9. What does `transaction.atomic()` inside Django `TestCase` tests do when testing `IntegrityError`?**  
Every Django `TestCase` wraps the test in a transaction. When PostgreSQL raises an `IntegrityError`, the transaction enters an aborted state until rolled back — wrapping the failing insert inside `with transaction.atomic():` creates a savepoint so assertions can continue safely.

**Q10. Why store `Ball.total_runs = batter_runs + extras_runs` as a `CheckConstraint`?**  
Prevents impossible cricket records (like 2 batter runs + 1 wide = 5 total runs) directly at the database engine level, complementing unit tests on the scoring engine.

**Q11. Why normalize email to lowercase on both serializer and `User.save()`?**  
PostgreSQL text equality is case-sensitive by default. Normalizing everywhere (`Fan@Example.com` → `fan@example.com`) prevents duplicate accounts that differ only by capitalization and keeps logins forgiving.

**Q12. Why does `LoginView` return the same generic `"Invalid email or password."` for both unknown email and wrong password?**  
To avoid **user enumeration** — attackers shouldn't be able to probe which emails have registered accounts based on different error messages.

**Q13. Why `localStorage` vs `HttpOnly` cookies for storing the JWT in Stage 5?**  
`localStorage` is simple and compatible with cross-origin Vercel (frontend) + Railway (Django) APIs and WebSocket token auth. **Honest security trade-off:** `localStorage` is readable by JavaScript if an XSS vulnerability ever existed, so we rely on React's auto-escaping, strict CSP/input sanitization, and zero `dangerouslySetInnerHTML`. In a strict production hardening pass, switching to `HttpOnly; Secure; SameSite` cookies with CSRF protection further mitigates XSS token theft.

**Q14. Why use `CheckConstraint(condition=...)` instead of `check=`?**  
In Django 5.2+, `check=` was deprecated/replaced by `condition=` in `CheckConstraint`. Using `condition=` keeps migrations clean and warning-free.

**Q15. Why keep `token` (access JWT) lifetime at 2 hours and `refresh` at 7 days?**  
Short-lived access tokens limit blast radius if a token leaks; refresh tokens let users stay logged in without re-entering passwords every few minutes.

**Q16. Why create a custom `User` model in Stage 4 *before* adding real production data?**  
Changing `AUTH_USER_MODEL` after initial migrations exist is notoriously painful because foreign keys across `admin`, `auth`, `predictions`, and `chat` point to it. Defining it up front keeps the schema clean from day one.

**Q17. Why index `(match, seq)` on `Ball` and `(user, created_at)` on `ChatMessage`?**  
WebSocket reconnect replay runs `WHERE match_id = 'demo' AND seq > ? ORDER BY seq ASC` constantly; the composite index turns it into an index scan. Rate limiting runs `COUNT(*) WHERE user_id = ? AND created_at >= now() - 10s`; indexing `(user, created_at)` makes every chat post stay fast.

**Q18. How do you migrate these models to live Neon PostgreSQL?**  
Once `backend/.env` has the direct Neon `DATABASE_URL`, running `manage.py migrate` applies the exact same generated migrations (`accounts`, `teams`, `players`, `matches`, `predictions`, `chat`) cleanly to PostgreSQL. *(Always keep honest: live Neon execution runs as soon as `.env` is configured.)*
