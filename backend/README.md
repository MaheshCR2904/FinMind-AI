# FinMind AI — Flask Backend (Phase 1 Foundation)

Modular Flask + MongoDB Atlas backend foundation for the FinMind AI web application.

## Setup & Installation

From `D:\FinMind-AI`:

```powershell
# 1. Navigate to backend folder
cd backend

# 2. Create a Python virtual environment
python -m venv .venv

# 3. Activate the virtual environment
.venv\Scripts\Activate.ps1

# 4. Install dependencies
pip install -r requirements.txt

# 5. Create your .env file from the template and fill in your MongoDB Atlas URI & JWT secret
copy .env.example .env
```

## Running the Server

```powershell
# With virtual environment activated inside D:\FinMind-AI\backend
python app.py
```

The API will start on `http://127.0.0.1:5000` (or the `PORT` configured in `.env`).

## Health Endpoint

- `GET /api/health` — Reports Flask application status, configuration diagnostics, and live MongoDB Atlas `ping` status (`200` when connected, `503` when database is unreachable or unconfigured).
