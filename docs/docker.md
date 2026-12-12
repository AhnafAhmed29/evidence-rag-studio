# Optional Docker Compose setup

The recommended first run is the [two-terminal localhost setup](../README.md#run-locally).
Compose uses PostgreSQL with pgvector, Redis, and Celery. The API and worker share a private
`document_data` volume at `/app/data`; the web container never mounts it. This layout runs on
one Docker host and does not require an object storage service.

## Start

Install Docker Desktop or Docker Engine with the Compose plugin. Stop any local servers already
using ports 3000 or 8000. From the project root:

```powershell
uv run --project services/backend --frozen python scripts/configure_docker.py
docker compose --env-file .env --env-file .env.docker config --quiet
docker compose --env-file .env --env-file .env.docker up --build -d
docker compose --env-file .env --env-file .env.docker ps
```

The script generates database passwords and internal tokens in `.env.docker`. It preserves an
existing file and creates `.env` from the example if needed on a fresh installation. Do not commit
either file or paste the output of an interpolated Compose configuration into an issue.

PostgreSQL and Redis start first, then the one-shot database migration runs before the API.
The web app and worker start when the API is ready. The backend image includes Tesseract with
English data; the web image installs only production dependencies at runtime.

Open [localhost:3000](http://localhost:3000) and register an account for this database.
[API docs](http://localhost:8000/docs) are also available over loopback. PostgreSQL and Redis
are available only inside the Compose network. No automatic import from the SQLite profile runs.

## Verify

```powershell
docker compose --env-file .env --env-file .env.docker logs --tail=60 migrate api worker
docker compose --env-file .env --env-file .env.docker exec worker uv run --no-sync celery -A app.worker:celery_app inspect ping
```

Upload the sample document, wait for **Indexed**, ask a question in extractive mode, follow a
citation, then delete the source. This verifies that API and worker can access the same object
files and that deletion works. The read-only health endpoints show API readiness separately
from worker health. The runtime database role has no superuser or row policy bypass privileges.
The migration and PostgreSQL initialization services use the admin credentials.

## Optional models

For trained retrieval on CPU, put these values in the root `.env`, rebuild, and reindex:

```dotenv
ERS_INSTALL_SEMANTIC=true
ERS_EMBEDDING=sentence-transformers
ERS_RERANKER=cross-encoder
```

The first model download needs network access. Cloud keys and models in the root `.env` are
passed only to the API. For a host Ollama server, set
`ERS_OLLAMA_URL=http://host.docker.internal:11434` if needed and set `ERS_OLLAMA_MODEL`.
Keep host Ollama access restricted. This Compose file uses local filesystem storage. An external
S3-compatible deployment is a separate integration; it requires a reviewed, private bucket and
appropriately scoped credentials.

## Upgrade from the former MinIO profile

This release uses a new default project name, `evidence-rag-studio-local`, and leaves existing
`evidence-rag-studio` volumes separate. It does not install, start, or automatically import the
old MinIO service. Stop the old stack using its original Compose file before starting this one so
ports are freed. Do not remove the old volumes or override the new project name to reuse the old
database by itself.

To carry existing Compose data forward, restore a consistent PostgreSQL backup and the original
document objects together. Keep each object's exact key and contents and restore them to the
new volume under `/app/data/objects`, accessible to the backend's `studio` user (UID 10001).
Test account access, document viewing, citations and deletion before retiring any backup or old
volume. Use the previous stack's private backup procedure to obtain the source data; the new
release does not ship the old object store.

## Stop, restart and back up

```powershell
docker compose --env-file .env --env-file .env.docker down
docker compose --env-file .env --env-file .env.docker up -d
```

Normal `down` keeps named volumes. For a consistent backup, pause writers and back up
PostgreSQL and `document_data` together, along with a private copy of your settings. Do not
regenerate database passwords while keeping a database initialized with the old ones.
This is a local profile, not a public deployment configuration. Review
[SECURITY.md](../SECURITY.md) before exposing it to other users.
