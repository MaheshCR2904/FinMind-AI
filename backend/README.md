# FinMind AI — Flask Backend

Modular Flask + PyMongo + JWT + GenAI + Financial Analytics backend for FinMind AI.

## Setup & Installation

From `D:\FinMind-AI\backend`:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Fill in `MONGO_URI`, `JWT_SECRET_KEY`, `CORS_ORIGINS`, and optional AI provider keys (`OPENAI_API_KEY` / `GEMINI_API_KEY`) inside `backend/.env`.

## Running Locally

- **Development server:**
  ```powershell
  .\.venv\Scripts\python.exe app.py
  ```
- **Production WSGI (Windows):**
  ```powershell
  .\.venv\Scripts\waitress-serve.exe --host=127.0.0.1 --port=5000 --threads=4 wsgi:app
  ```
- **Production WSGI (Linux / Render / Railway):**
  ```bash
  gunicorn --config gunicorn.conf.py wsgi:app
  ```

## Automated Tests

From `D:\FinMind-AI`:

```powershell
$env:PYTHONPATH='backend'
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

## Production & API Guide

See [../DEPLOYMENT.md](../DEPLOYMENT.md) for environment variables, security hardening, MongoDB Atlas configuration, and complete REST API endpoints.
