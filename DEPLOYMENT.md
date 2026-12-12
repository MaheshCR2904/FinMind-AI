# FinMind AI — Production Deployment & Operations Guide

> Never commit `.env` files, MongoDB Atlas credentials, `JWT_SECRET_KEY`, or AI API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`) to version control.

---

## 1. Architecture Overview

- **Frontend (Vercel):** React 18 + Vite 6 + Tailwind CSS 4 built into static assets (`dist/`) with `React.lazy` route splitting, `vercel.json` SPA rewrites, and security/cache headers.
- **Backend (Render / Railway / Fly.io):** Python Flask REST API served via `gunicorn` (`wsgi:app`, `gunicorn.conf.py`, `Procfile`) on Linux or `waitress-serve` on Windows.
- **Database (MongoDB Atlas):** `finmind_ai` database accessed with PyMongo connection pooling, TLS (`certifi`), and automatic startup indexes (`database/mongodb.py`).

---

## 2. Environment Variable Reference

### Frontend (`D:\FinMind-AI\.env` / Vercel Project Settings)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Full HTTPS base URL of the deployed Flask `/api` root (no trailing slash). | `https://finmind-ai-api.onrender.com/api` |

### Backend (`D:\FinMind-AI\backend\.env` / Python Host Environment)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `FLASK_ENV` | Yes | Set to `production` in deployed environments (`DEBUG` stays `False`). |
| `PORT` | Auto/Yes | Listening port provided by host (default `5000`). |
| `MONGO_URI` | Yes | MongoDB Atlas SRV connection string (`mongodb+srv://...`). |
| `MONGO_DB_NAME` | Yes | Database name (`finmind_ai`). |
| `MONGO_MAX_POOL_SIZE` | Optional | Max PyMongo connections per worker (default `25`). |
| `MONGO_MIN_POOL_SIZE` | Optional | Min warm PyMongo connections per worker (default `2`). |
| `JWT_SECRET_KEY` | Yes | Strong random secret (`>= 32` characters). Generate with `python -c "import secrets; print(secrets.token_hex(32))"`. |
| `JWT_ACCESS_TOKEN_EXPIRES` | Yes | Access token TTL in seconds (recommended `900` = 15 min). |
| `JWT_REFRESH_TOKEN_EXPIRES` | Yes | Refresh token TTL in seconds (recommended `604800` = 7 days). |
| `CORS_ORIGINS` | Yes | Comma-separated allowed frontend origins (e.g. `https://finmind-ai.vercel.app`). Never use `*` in production. |
| `RATELIMIT_STORAGE_URI` | Optional | Rate limiter backend (`memory://` for single worker, `redis://...` for multi-worker production). |
| `AI_PROVIDER` | Optional | `openai`, `gemini`, or `openai_compatible`. |
| `AI_MODEL` | Optional | e.g. `gpt-4o-mini` or `gemini-2.0-flash`. |
| `OPENAI_API_KEY` | Optional | Server-side OpenAI API key (used when `AI_PROVIDER=openai`). |
| `GEMINI_API_KEY` | Optional | Server-side Gemini API key (used when `AI_PROVIDER=gemini`). |
| `AI_BASE_URL` | Optional | Custom OpenAI-compatible base URL. |
| `AI_TIMEOUT_SECONDS` | Optional | External LLM request timeout (default `20`). |

---

## 3. Deploying Backend (Render / Railway)

1. Push the repository to GitHub (confirm `git status` does not track `.env` or `backend/.env`).
2. **Option A — Render Blueprint (`render.yaml`):**
   - Connect the repository in Render -> **New +** -> **Blueprint** (reads [render.yaml](file:///d:/FinMind-AI/render.yaml)).
   - Fill in `MONGO_URI`, `CORS_ORIGINS` (your Vercel URL), and optional `OPENAI_API_KEY` / `GEMINI_API_KEY`.
3. **Option B — Manual Python Web Service (Render / Railway / VPS):**
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn --config gunicorn.conf.py wsgi:app`
   - Health Check Path: `/api/health`
4. Verify live health check:
   - `GET https://<your-backend-domain>/api/health` must return `200` with `"status": "ok"` and `"database.connected": true`.

---

## 4. Deploying Frontend (Vercel)

1. Ensure [vercel.json](file:///d:/FinMind-AI/vercel.json) is committed at the repository root.
2. In Vercel (or via `vercel --prod` after signing in):
   - Import the repository with **Framework Preset:** `Vite`, **Build Command:** `npm run build`, **Output Directory:** `dist`.
   - Set **Environment Variable** `VITE_API_BASE_URL` = `https://<your-backend-domain>/api` for Production (and Preview if desired).
3. After Vercel assigns your `https://<project>.vercel.app` URL, set `CORS_ORIGINS` on your backend host to that exact `https://...vercel.app` origin and redeploy/restart the backend.

---

## 5. MongoDB Atlas Production Checklist

- **Least-Privilege Database User:** Keep `finmind_app` scoped to `readWrite` on `finmind_ai` only (never Atlas Admin).
- **Network Access:** Restrict IP Access List to your Python backend's outbound IPs (or VPC peering / PrivateLink); avoid leaving `0.0.0.0/0` unrestricted when static outbound IPs are available.
- **Indexes:** Verified automatically on startup via `ensure_indexes(db)` in [mongodb.py](file:///d:/FinMind-AI/backend/database/mongodb.py) across `users`, `revoked_tokens`, `password_reset_tokens`, `transactions`, `savings_goals`, `financial_profiles`, `user_settings`, `chat_sessions`, `chat_messages`, `ai_insights`, `financial_alerts`, `forecasts`, `reports`, `recurring_patterns`, `connected_accounts`, `account_consents`, `account_sync_logs`, `statement_import_batches`, and `category_rules`.
- **Backups & Recovery:** Enable MongoDB Atlas Cloud Backup / Continuous Cloud Backup snapshots in Atlas Cluster settings (M10+ for automated continuous snapshots, or `mongodump` scheduled backups on M0/M2 tiers).

---

## 6. REST API Quick Reference

| Group | Endpoints | Auth |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | Public / JWT |
| **Financial Data** | `GET/POST /api/transactions`, `GET/PUT/DELETE /api/transactions/<id>`, `GET/POST /api/savings-goals`, `GET/PUT/DELETE /api/savings-goals/<id>`, `GET/PUT /api/profile`, `GET/PUT /api/settings` | JWT |
| **AI Intelligence** | `GET /api/ai/status`, `POST /api/ai/analyze-finances`, `GET /api/ai/insights`, `POST /api/ai/budget-recommendations`, `POST /api/ai/chat`, `GET /api/ai/chat/history`, `DELETE /api/ai/chat/history/<id>`, `POST /api/ai/categorize-expense`, `GET /api/ai/financial-health`, `GET /api/ai/alerts`, `PUT /api/ai/alerts/<id>/read`, `GET /api/ai/forecasts` | JWT |
| **Analytics & Reports** | `GET /api/analytics/overview`, `GET /api/analytics/income-expenses`, `GET /api/analytics/categories`, `GET /api/analytics/trends`, `GET /api/analytics/comparisons`, `GET /api/analytics/spending-patterns`, `POST /api/analytics/simulate`, `GET /api/analytics/recurring-expenses`, `PUT /api/analytics/recurring-expenses/<key>/status`, `POST /api/analytics/ai-explanation`, `GET /api/reports`, `POST /api/reports/generate`, `GET /api/reports/<id>/download?format=pdf\|csv` | JWT |
| **FinMind Connect (AA & Imports)** | `GET /api/connections`, `POST /api/connections/initialize`, `GET /api/connections/status`, `POST /api/connections/callback`, `DELETE /api/connections/<account_id>`, `GET /api/connections/consents`, `GET /api/connections/consents/<consent_id>`, `POST /api/connections/consents/<consent_id>/revoke`, `POST /api/connections/sync`, `GET /api/connections/sync-history`, `GET /api/connections/sync-status`, `POST /api/imports/statements`, `GET /api/imports`, `GET /api/imports/<import_id>`, `POST /api/imports/<import_id>/confirm`, `DELETE /api/imports/<import_id>` | JWT / Signed Webhook |

---

## 7. Account Aggregator (RBI AA) Partner Onboarding Guide

FinMind Connect (`backend/integrations/account_aggregator/`) ships in **`sandbox`** mode by default and **explicitly blocks live production AA data access** (`HTTP 503 AA_PRODUCTION_NOT_AUTHORIZED`) until an authorized RBI Financial Information User (FIU) & Technical Service Provider (TSP) partnership is onboarded.

### Regulatory & Compliance Prerequisites
1. **RBI FIU Eligibility:** Only RBI-regulated entities (or partnered entities operating under a compliant Sahamati-certified FIU/TSP arrangement such as Setu, Finvu, OneMoney, or CAMSfinserv) may access live Financial Information Provider (FIP) bank data via Account Aggregator.
2. **Prohibited Practices:** Never scrape consumer payment apps (PhonePe, Google Pay, Paytm) or bank portals, and never request or store UPI PINs, banking passwords, or OTPs.
3. **Consent Governance:** Live consents must record ReBIT-compliant purpose codes, date ranges, FI types, expiry timestamps, and immediate revocation handling.

### Activating Production AA Provider
1. Complete onboarding, VAPT/ReBIT compliance audit, and sandbox certification with an RBI-licensed AA/TSP partner.
2. Implement the partner's signed ReBIT consent, FI request, and fetch endpoints in [production_provider.py](file:///d:/FinMind-AI/backend/integrations/account_aggregator/production_provider.py).
3. Configure these server-side environment variables in your production backend (never commit them or expose them to React):
   - `AA_PROVIDER_MODE=production`
   - `AA_PRODUCTION_ENABLED=true`
   - `AA_FIU_ELIGIBILITY_VERIFIED=true`
   - `AA_PARTNER_NAME=<certified partner name>`
   - `AA_FIU_ID=<registered FIU ID>`
   - `AA_CLIENT_ID=<partner client ID>`
   - `AA_CLIENT_SECRET=<partner client secret>`
   - `AA_API_BASE_URL=<partner production API URL>`
   - `AA_WEBHOOK_SECRET=<HMAC-SHA256 webhook verification secret>`
   - `STATEMENT_MAX_FILE_BYTES=10485760`
4. Configure your AA partner webhook URL to call `POST /api/connections/callback` with HMAC-SHA256 signature headers verified by `ProductionAAProvider.verify_callback()`.

---

## 8. Troubleshooting

- **Browser `Network Error` on Login/Signup:** Backend is unreachable or `VITE_API_BASE_URL` points to `127.0.0.1` instead of your live HTTPS backend URL. Rebuild frontend after updating `VITE_API_BASE_URL`.
- **CORS Blocked Error:** `CORS_ORIGINS` on backend does not exactly match the frontend origin (check trailing slashes and `https://` vs `http://`).
- **`503` on `/api/health`:** `MONGO_URI` is missing/invalid or Atlas Network Access is blocking the backend host IP.
- **404 on Refreshing `/dashboard/analytics`:** Ensure `vercel.json` is in project root with the SPA catch-all rewrite to `/index.html`.
- **AI Responses Showing `statistical_engine`:** Set `OPENAI_API_KEY` (or `AI_PROVIDER=gemini` + `GEMINI_API_KEY`) in backend environment variables and restart the WSGI server.
