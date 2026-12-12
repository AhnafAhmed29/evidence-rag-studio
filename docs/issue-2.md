# Issue #2 — Complete the evidence workspace

Branch: feat/002-complete-workspace

The user expanded this issue to complete the application, add light/dark themes, redesign the interface,
and provide a beginner VS Code guide and file structure. ADR 0002 records the scope change from the
original eight-milestone schedule.

## Delivered behavior

Accounts, persistent private collections, versioned uploads, background ingestion, native PDF extraction,
OCR fallback, lexical/vector/hybrid/reranked retrieval, optional provider/model adapters, validated citations,
source navigation/highlights/crops, feedback/history, isolated evaluation, metrics, and optional infrastructure.

The offline default is deliberately executable without third-party model services. The UI identifies the
active embedding/provider/reranker so a fallback cannot masquerade as a trained model.

## Acceptance

- A user can create an account, upload the sample, wait for indexing, ask, select a citation, and inspect text/page evidence.
- Two users cannot read, retrieve, download, crop, retry, delete, or rate each other's resources.
- New versions and deletion cannot preserve current-looking stale citations.
- Invalid model citations are withheld without saving a partial answer.
- Native/rotated PDF geometry, OCR, body limits, retry/idempotency, and exact offsets have focused checks.
- Light/dark themes persist, and the UI has accessible labels, keyboard controls, loading, empty, and error states.
- The beginner guide uses the actual Python 3.14 configuration and explains venv/interpreter/ports.
- Lint, format, typing, tests, build, hygiene, and archive validation are recorded honestly.

## Upgrade notes

The new source replaces the foundation page, CSS, backend configuration, router, application factory,
root environment example, CI, README, security/contributing docs, and liveness version.
New modules are under app/db, documents, ingestion, retrieval, generation, citations, and evaluation.
The archive does not carry .git, .env, node_modules, .venv, data, models, caches, or previous private files.
The Issue #1 service-status component and the Tailwind toolchain it alone used were removed in the UI refresh; `/api/health` remains.

## Suggested PR

Title: feat: complete the private evidence workspace with ingestion and cited answers

Explain the complete workflow, the two runtime profiles, the compact source map and rendered-page decision,
the executed checks, the 40-case evaluation scope, and any services/models not exercised live.
Link the actual GitHub Issue #2 after creating it. No remote or push is performed by this archive.
