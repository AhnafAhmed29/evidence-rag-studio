# Backend

Python 3.14 default (supported project range >=3.12,<3.15).
From this directory: `uv sync --frozen --python 3.14`, then run the venv Python:
`python -m uvicorn app.main:app --reload --port 8000 --no-access-log`.

See ../../docs/development.md for interpreter activation, configuration, OCR, models, and troubleshooting.
Run `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app`, and `uv run pytest`.
Evaluation CLI: `uv run python -m app.evaluation --output ../../evals/results/local/run.json`.
Celery: `uv run celery -A app.worker:celery_app worker --loglevel=WARNING` after configuring infrastructure.
