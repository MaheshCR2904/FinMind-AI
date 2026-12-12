# FinMind AI — Intelligent Personal Budget Planner

> **Your Money. Your Decisions. Your AI.**

FinMind AI is a full-stack personal financial intelligence platform combining a React 18 + Vite 6 + Tailwind CSS 4 frontend with a Flask + MongoDB Atlas (`finmind_ai`) + JWT + GenAI analytics backend.

---

## Implemented Capabilities (Phases 1–7)

| Module | Routes / Scope | Key Features |
| :--- | :--- | :--- |
| **Authentication (Phase 2)** | `/login`, `/register`, `/forgot-password`, `/api/auth/*` | Werkzeug password hashing, lowercase unique emails, JWT access/refresh tokens, MongoDB token revocation, rate limiting, and user isolation. |
| **Financial Data (Phase 3)** | `/dashboard`, `/dashboard/transactions`, `/dashboard/settings`, `/api/transactions`, `/api/savings-goals`, `/api/profile`, `/api/settings` | Full transaction CRUD & filtering, savings goals progress & auto-completion, financial profile budgets, persistent settings, and live dashboard KPIs. |
| **AI Intelligence (Phase 4)** | `/dashboard/budget`, `/dashboard/assistant`, `/dashboard/forecast`, `/api/ai/*` | Configurable OpenAI/Gemini/compatible LLM gateway with PII stripping, AI financial analyzer, adaptive budget recommendations, MongoDB-persisted AI chat history, smart expense categorization, explainable 0–100 financial health score, deduplicated smart alerts, and forecasting. |
| **Advanced Analytics & Reports (Phase 5)** | `/dashboard/analytics`, `/dashboard/patterns`, `/dashboard/comparisons`, `/dashboard/simulator`, `/dashboard/reports`, `/api/analytics/*`, `/api/reports/*` | Multi-period analytics charts, behavioral spending patterns, recurring expense detection with confirm/dismiss status, What-If simulator (6M/12M non-mutating projections), period comparison engine, AI report Q&A, and server-side PDF/CSV report exports. |
| **Production Readiness (Phase 6)** | [vercel.json](vercel.json), [wsgi.py](backend/wsgi.py), [gunicorn.conf.py](backend/gunicorn.conf.py), [render.yaml](render.yaml), [DEPLOYMENT.md](DEPLOYMENT.md) | `React.lazy` route splitting + Vite `manualChunks`, React `ErrorBoundary`, WSGI server configs (`gunicorn` / `waitress`), MongoDB connection pooling, security response headers, and structured logging. |
| **FinMind Connect (Phase 7)** | `/dashboard/connected-accounts`, `/api/connections/*`, `/api/imports/*` | Regulatory-gated RBI Account Aggregator provider abstraction (`sandbox` simulated vs. gated `production`), explicit consent lifecycle & revocation, idempotent transaction sync with transfer detection & category learning, plus PDF/CSV bank statement parser with editable preview and deduplication. |

---

## Tech Stack

- **Frontend:** React 18, Vite 6, React Router 7, Tailwind CSS v4, Recharts, GSAP, Framer Motion, Axios
- **Backend:** Python, Flask, Flask-JWT-Extended, Flask-CORS, Flask-Limiter, `fpdf2`, Gunicorn / Waitress
- **Database:** MongoDB Atlas (`pymongo`, `certifi`, `dnspython`)
- **Testing:** `pytest` (backend), Vitest + React Testing Library (frontend)

---

## Local Development

### 1. Backend (`D:\FinMind-AI\backend`)

```powershell
cd backend
.\.venv\Scripts\python.exe app.py
```

### 2. Frontend (`D:\FinMind-AI`)

```powershell
npm install
npm run dev
```

Open **http://localhost:5173/** (API requests target `VITE_API_BASE_URL` in `.env`, defaulting to `http://127.0.0.1:5000/api`).

---

## Verification & Build Scripts

```powershell
# Backend test suite
$env:PYTHONPATH='backend'; backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend test suite
npm test

# Production bundle build (code-split chunks in dist/)
npm run build
```

---

## Deployment

Full instructions for deploying the frontend to **Vercel**, the Flask API to **Render / Railway**, and hardening **MongoDB Atlas** are documented in [DEPLOYMENT.md](DEPLOYMENT.md).
