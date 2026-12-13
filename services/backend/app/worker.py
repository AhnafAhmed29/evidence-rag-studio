"""Celery CLI: uv run celery -A app.worker:celery_app worker --loglevel=INFO."""

from app.ingestion.jobs import make_worker

celery_app = make_worker()
