FROM python:3.14.10-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng libstdc++6 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv==0.13.9
RUN useradd --create-home --uid 10001 studio
WORKDIR /app
COPY --chown=studio:studio services/backend/pyproject.toml services/backend/uv.lock services/backend/README.md services/backend/alembic.ini ./services/backend/
COPY --chown=studio:studio services/backend/app ./services/backend/app
COPY --chown=studio:studio services/backend/migrations ./services/backend/migrations
COPY --chown=studio:studio configs/retrieval.yaml ./configs/retrieval.yaml
COPY --chown=studio:studio evals/questions.json ./evals/questions.json
COPY --chown=studio:studio evals/corpus ./evals/corpus
# Docker populates a new document volume from this directory, including its ownership.
RUN install -d -m 0700 -o studio -g studio /app/data /app/data/objects /home/studio/.cache
USER studio
WORKDIR /app/services/backend
ARG SEMANTIC=false
RUN if [ "$SEMANTIC" = "true" ]; then uv sync --frozen --no-dev --extra semantic; else uv sync --frozen --no-dev; fi
ENV ERS_DATA_DIR=/app/data
EXPOSE 8000
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
