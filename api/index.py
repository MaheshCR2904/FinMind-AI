"""Vercel Serverless WSGI entrypoint exposing the existing Flask backend application."""

from pathlib import Path
import sys

BACKEND_DIR = str(Path(__file__).resolve().parent.parent / 'backend')
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import app  # noqa: E402,F401
