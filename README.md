# KRIKBUZZ LIVE

Real-time cricket match centre built for the **India AI Open Round 2 — Full Stack Developer Assessment**.

> Current status: **Stage 1 — Project Foundation** (see [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md)).

## Architecture & Stack
- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Python 3.12, Django 5.2 LTS, Django REST Framework, Django Channels (Daphne ASGI)
- **Database:** Neon PostgreSQL (`psycopg[binary,pool]`)
- **Channel Layer:** Upstash Redis (`RedisPubSubChannelLayer`) in multi-process/production; `InMemoryChannelLayer` for isolated dev/tests
- **AI:** Google Gemini API (`google-genai` SDK) behind a swappable provider abstraction (added in Stages 11–12)

See [ARCHITECTURE.md](ARCHITECTURE.md) for system diagrams, database schema, WebSocket replay design, and deployment plan.

## Local Setup

### 1. Backend (Python 3.12)
```powershell
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
# Edit backend/.env and add your Neon PostgreSQL DATABASE_URL (and a DJANGO_SECRET_KEY)
cd backend
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

Quick health check:
- `GET http://localhost:8000/api/health` → `{"status": "ok"}`

### 2. Frontend (Next.js)
```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Tests
```powershell
# Backend tests (uses DATABASE_URL from backend/.env, or USE_SQLITE_FOR_DEV=1 for isolated checks)
cd backend
.\.venv\Scripts\python.exe manage.py test

# Frontend lint & production build
cd frontend
npm run lint
npm run build
```

## Security Notes
- Never commit `.env`, `.env.local`, API keys, or `Task.txt`.
- All AI, database, Redis, and external cricket API secrets stay strictly in `backend/.env`.
