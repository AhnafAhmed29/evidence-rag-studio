# Project structure

Open the project root in VS Code. Python 3.14 runs the backend; Node 24 runs the web app.

| Location | Responsibility |
|---|---|
| apps/web/app | App routes, layouts, styles, private backend proxy |
| apps/web/components | Refreshed interface, source viewer, menus, evaluation polling, API-limit notification |
| apps/web/lib | Typed API contracts, errors, responsive drawer focus, provider cooldown state |
| apps/web/server.mjs | Proxy configuration, TCP-peer capture, and Next launcher |
| services/backend/app/api | Owner-scoped HTTP endpoints |
| services/backend/app/ingestion | Bounded parser subprocesses and recoverable jobs |
| services/backend/app/retrieval | SQL ranking, bounded local cache, models, cached YAML config |
| services/backend/app/generation | Extractive/local/cloud providers, Groq/Gemini adapters, sanitized limit/error metadata |
| services/backend/app/citations | Exact quote, offset, ownership and page-box validation |
| services/backend/app/documents | Private storage, render cache, durable cleanup |
| services/backend/app/evaluation | Isolated dataset runner and background evaluation tasks |
| services/backend/app/db | ORM, owner-scoped sessions, RLS definitions |
| services/backend/migrations | Frozen 0001 and additive/backfilled 0002 |
| services/backend/tests | Account/isolation, PDF/OCR, races, cleanup, migration and optional PostgreSQL tests |
| e2e | Production HTTP proxy test and browser workflow smoke tests |
| evals | Authored 40-case dataset, 27 sources, binary fixtures, measured references |
| configs | Retrieval/chunk settings loaded once per process |
| infra / compose.yaml | Optional PostgreSQL, Redis, Celery, and filesystem volume setup |
| scripts | Repository hygiene and safe Compose credential setup/upgrade |
| docs | VS Code setup, Groq/Gemini guide, upgrade steps, review decisions, validation and limits |

## Source files

The archive excludes dependencies, environments, private data, generated reports/caches, and Git metadata.

```text
.dockerignore
.editorconfig
.env.example
.github/dependabot.yml
.github/pull_request_template.md
.github/workflows/ci.yml
.gitignore
.nvmrc
.prettierignore
.python-version
.vscode/extensions.json
.vscode/settings.json
CHANGELOG.md
CONTRIBUTING.md
LICENSE
README.md
SECURITY.md
THIRD_PARTY_NOTICES.md
apps/web/app/api/health/route.test.ts
apps/web/app/api/health/route.ts
apps/web/app/api/v1/[...path]/route.test.ts
apps/web/app/api/v1/[...path]/route.ts
apps/web/app/globals.css
apps/web/app/layout.tsx
apps/web/app/page.test.tsx
apps/web/app/page.tsx
apps/web/components/answer-view.tsx
apps/web/components/auth-screen.test.tsx
apps/web/components/auth-screen.tsx
apps/web/components/evaluation-panel.test.tsx
apps/web/components/evaluation-panel.tsx
apps/web/components/evidence-viewer.test.tsx
apps/web/components/evidence-viewer.tsx
apps/web/components/icons.tsx
apps/web/components/library-pane.tsx
apps/web/components/menu.test.tsx
apps/web/components/menu.tsx
apps/web/components/provider-limit-notice.tsx
apps/web/components/theme-control.test.tsx
apps/web/components/theme-control.tsx
apps/web/components/workspace.test.tsx
apps/web/components/workspace.tsx
apps/web/eslint.config.mjs
apps/web/lib/api.test.ts
apps/web/lib/api.ts
apps/web/lib/proxy-env.mjs
apps/web/lib/proxy-env.test.mjs
apps/web/lib/types.ts
apps/web/lib/use-drawer-focus.test.tsx
apps/web/lib/use-drawer-focus.ts
apps/web/lib/use-provider-limits.test.tsx
apps/web/lib/use-provider-limits.ts
apps/web/next-env.d.ts
apps/web/next.config.mjs
apps/web/package.json
apps/web/public/sample-policy.md
apps/web/server.mjs
apps/web/tsconfig.json
apps/web/vitest.config.ts
apps/web/vitest.setup.ts
compose.yaml
configs/retrieval.yaml
docs/adr/0001-monorepo-and-toolchains.md
docs/adr/0002-complete-workspace-and-portable-profile.md
docs/architecture.md
docs/cloud-providers.md
docs/development.md
docs/docker.md
docs/issue-2.md
docs/limitations.md
docs/product-spec.md
docs/publishing.md
docs/review-response.md
docs/review.md
docs/structure.md
docs/upgrade.md
docs/validation-history.md
docs/validation.md
e2e/proxy.spec.ts
e2e/workspace.spec.ts
evals/README.md
evals/corpus/access-control.md
evals/corpus/archive-policy.md
evals/corpus/backup-policy.md
evals/corpus/battery-protocol.md
evals/corpus/canteen-hours.md
evals/corpus/data-retention.md
evals/corpus/distractor-01.md
evals/corpus/distractor-02.md
evals/corpus/distractor-03.md
evals/corpus/distractor-04.md
evals/corpus/distractor-05.md
evals/corpus/distractor-06.md
evals/corpus/distractor-07.md
evals/corpus/distractor-08.md
evals/corpus/distractor-09.md
evals/corpus/distractor-10.md
evals/corpus/distractor-11.md
evals/corpus/distractor-12.md
evals/corpus/field-notes.md
evals/corpus/incident-procedure.md
evals/corpus/network-guide.md
evals/corpus/release-notes.md
evals/corpus/resource-policy.md
evals/corpus/shipping-guide.md
evals/corpus/travel-policy.md
evals/corpus/water-safety.md
evals/corpus/workshop-booking.md
evals/fixtures/coordinate-policy.pdf
evals/fixtures/scanned-note.png
evals/fixtures/scanned-policy.pdf
evals/fixtures/windows-encoding.pdf
evals/questions.json
evals/results/reference/offline-v2.json
evals/results/reference/offline.json
evals/results/reference/semantic.json
infra/backend.Dockerfile
infra/postgres/init-runtime-role.sh
infra/web.Dockerfile
package-lock.json
package.json
playwright.config.ts
scripts/check_repository_hygiene.py
scripts/configure_docker.py
scripts/init_ci_postgres.py
scripts/upgrade_docker_secrets.py
services/backend/README.md
services/backend/alembic.ini
services/backend/app/__init__.py
services/backend/app/api/__init__.py
services/backend/app/api/dependencies.py
services/backend/app/api/router.py
services/backend/app/api/routes/__init__.py
services/backend/app/api/routes/answers.py
services/backend/app/api/routes/auth.py
services/backend/app/api/routes/documents.py
services/backend/app/api/routes/evaluations.py
services/backend/app/api/routes/health.py
services/backend/app/citations/__init__.py
services/backend/app/citations/resolve.py
services/backend/app/core/__init__.py
services/backend/app/core/body_limit.py
services/backend/app/core/config.py
services/backend/app/core/security.py
services/backend/app/db/__init__.py
services/backend/app/db/models.py
services/backend/app/db/session.py
services/backend/app/documents/__init__.py
services/backend/app/documents/maintenance.py
services/backend/app/documents/rendering.py
services/backend/app/documents/storage.py
services/backend/app/documents/validation.py
services/backend/app/evaluation/__init__.py
services/backend/app/evaluation/__main__.py
services/backend/app/evaluation/runner.py
services/backend/app/evaluation/tasks.py
services/backend/app/generation/__init__.py
services/backend/app/generation/errors.py
services/backend/app/generation/gemini.py
services/backend/app/generation/providers.py
services/backend/app/ingestion/__init__.py
services/backend/app/ingestion/extract.py
services/backend/app/ingestion/jobs.py
services/backend/app/initialize_storage.py
services/backend/app/main.py
services/backend/app/model_setup.py
services/backend/app/retrieval/__init__.py
services/backend/app/retrieval/cache.py
services/backend/app/retrieval/config.py
services/backend/app/retrieval/engine.py
services/backend/app/schemas/__init__.py
services/backend/app/schemas/health.py
services/backend/app/schemas/workspace.py
services/backend/app/worker.py
services/backend/migrations/env.py
services/backend/migrations/versions/0001_workspace.py
services/backend/migrations/versions/0002_review_hardening.py
services/backend/pyproject.toml
services/backend/tests/__init__.py
services/backend/tests/conftest.py
services/backend/tests/test_cloud_providers.py
services/backend/tests/test_core.py
services/backend/tests/test_evidence.py
services/backend/tests/test_health.py
services/backend/tests/test_job_boundaries.py
services/backend/tests/test_postgres_integration.py
services/backend/tests/test_review_hardening.py
services/backend/tests/test_settings.py
services/backend/tests/test_workspace.py
services/backend/uv.lock
tsconfig.e2e.json
```
