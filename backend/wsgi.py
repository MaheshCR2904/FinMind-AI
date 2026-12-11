"""Production WSGI entrypoint for Gunicorn (Linux) and Waitress (Windows)."""

from app import create_app

app = create_app()
