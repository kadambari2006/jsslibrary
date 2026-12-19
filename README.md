# BOOKBRIDGE — Digital Engineering Library & Book Exchange

One Library. Every Branch. Unlimited Knowledge.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkadambari2006%2Fjsslibrary)

Click **Deploy with Vercel** above to deploy both the React + Vite frontend and the FastAPI backend in one Vercel project with zero manual build configuration (`vercel.json` handles everything automatically).

## Architecture

- **Frontend (`frontend/`)**: React + Vite + Tailwind CSS, built into `frontend/dist` and served by Vercel's CDN. Includes book cover images (`frontend/public/covers/`) and branding (`frontend/public/logo.jpg`).
- **Backend (`backend/`, `api/index.py`)**: FastAPI serverless API serving `/api/*` and `/uploads/*`, with SQLite (`/tmp/bookbridge.db`) by default on Vercel or PostgreSQL when `DATABASE_URL` is configured.
- **Daily Cron**: `/api/cron/daily-fines` (`0 2 * * *`) configured in `vercel.json`.

## Optional Environment Variables (Vercel)

None are required to launch in demo mode. Add these in Vercel Project Settings if needed:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for persistent storage across cold starts (defaults to ephemeral SQLite `/tmp/bookbridge.db`). |
| `BOOKBRIDGE_SECRET_KEY` | Custom JWT signing secret. |
| `CRON_SECRET` | Optional bearer token to protect `/api/cron/daily-fines`. |

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@bookbridge.edu` | `admin123` |
| Librarian | `librarian@bookbridge.edu` | `librarian123` |
| Student | `aarav.sharma@bookbridge.edu` | `student123` |

## Local Development

```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/`.
