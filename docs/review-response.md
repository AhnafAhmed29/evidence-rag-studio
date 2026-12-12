# Review recommendations implemented — October 20, 2026

The uploaded `reviewOfUpdate.md` was checked against the uploaded refreshed project. The IBM Plex fonts,
neutral surfaces, evidence colour, text-first source viewer, drag-and-drop upload, persistent themes,
and responsive layout are preserved. This is an implementation follow-up, not another visual redesign.
The original review remains in [review.md](review.md); this document records the resulting decisions.

## Priority items

| # | Recommendation | Result |
|---|---|---|
| 1 | Auth limit shared behind proxy | Node captures the TCP peer and replaces forwarding headers; proxy sends an optional internal secret. Backend validates proxy trust, limits normalized email digests independently, and retains a coarser IP limit. No raw browser X-Forwarded-For chain is trusted. |
| 2 | Locks held through provider calls | Retrieval snapshot closes before generation. A short save transaction locks documents/versions in order, checks version/reindex identities, validates citations, and persists atomically. Concurrent delete/retry/replacement yields 409. |
| 3 | Full corpus read on every query | PostgreSQL does bounded SQL ranking and loads shortlist text without stored embeddings. SQLite caches bounded per-version snapshots; term counts and BM25 statistics are persisted during indexing. YAML is cached per process. |
| 4 | Objects removed before commit | Metadata removal and owner-scoped cleanup keys commit together. Immediate and periodic drains retry storage failures. A failed delete commit keeps files and rows intact. |
| 5 | Mutable migration 0001 | Frozen explicit Alembic definitions replace live model imports. Revision 0002 adds and backfills the new schema. Upgrade regression verifies preservation of existing rows. |
| 6 | One unreadable PDF page fails the file | Per-page OCR failure retains native words and records OCR_UNAVAILABLE. Readable pages index; document/page warnings explain incomplete content. Fully unreadable files still fail clearly. |
| 7 | Subprocess on every page/crop view | First render is cached under a private opaque key and reused by page/crop routes. Reindex, supersession, and deletion invalidate it. Authorization is checked on each request; responses stay private/no-store. |
| 8 | Ambiguous quote rejects an answer | Deliberately retain atomic rejection instead of dropping claims or guessing a location. Error guidance suggests extractive mode or a more specific passage. Added verified page offsets prevent Text view highlighting the wrong repeated occurrence elsewhere on a page. |
| 9 | Fixed 384-dimensional embeddings | Configured dimensions are included in semantic model identity and validated at ingestion/query time. Migration permits PostgreSQL variable-width vectors; shipped HNSW expression index covers 384, other widths use exact search. A mocked non-384 model is exercised on SQLite. |
| 10 | Evaluation cannot distinguish modes | 40 questions, 27 documents, paraphrases, distractors, multiple-source references, unanswerable cases, complete-evidence coverage, abstention diagnostics, and deterministic bootstrap intervals. Actual v2 hashing results are exported; weaknesses remain visible. |

## Secondary items

- Chunks prefer sentence endings within pages. Cross-page stitching is deferred: a citation currently
  resolves to one immutable page. Supporting multi-page spans requires a new citation contract and geometry
  tests; adding overlap without that mapping would create misleading highlights.
- Indexed `answer_documents` links replace scanning every answer's JSON on source updates/deletion. Existing
  answers are backfilled by migration 0002.
- `GET /answers` returns summaries; `GET /answers/{id}` returns the owner-scoped full payload. The refreshed
  UI loads details when a saved question is selected and guards against out-of-order source/history responses.
- Evaluations run on the local/Celery dispatcher with persisted state, leases, attempt fencing, polling,
  failure reporting, and periodic recovery. They no longer occupy a long HTTP request.
- OpenAI receives a conservative structure-only schema; original Pydantic length/count limits and citation
  validation still run locally. HTTP contracts are tested; no live paid call or provider certification is claimed.
- Metrics require a bearer token when configured and in production. Compose generates internal tokens;
  existing installations have an idempotent upgrade script that preserves existing credentials.
- Existing-account registration responses remain explicit for this local tool and are documented in SECURITY.md.
- Capabilities uses `app.__version__`.
- A periodic API maintenance thread recovers pending/expired jobs and drains cleanup keys using owner-scoped
  sessions. It works with either dispatcher; no RLS bypass or Celery beat service is introduced.
- Playwright production smoke tests and a CI job are added. They cover desktop/mobile and OS light/dark
  preferences. A separate real production-proxy test ran successfully without a browser binary.
- Menus support keyboard traversal and focus restoration. Responsive drawers trap focus, make background
  content inert, restore focus on close, and allow native settings/deletion dialogs to manage their own focus.
  OS theme changes are observed until a user preference is saved.

## Boundaries and evidence

See [validation.md](validation.md) for executed checks. Chromium downloads returned HTML in this environment,
so the new viewport browser tests are supplied but not claimed to have passed here. Docker/PostgreSQL and
live paid models were not run. SQLite, private object storage, parser subprocesses, and the built Next proxy
were exercised with real requests. New model dimensions were tested with a deterministic fixture model,
not a newly downloaded trained model.

No recording is supplied: a 30-second demonstration should be captured from a verified browser run on your
machine, showing citation selection, text/page highlights, and theme switching. A recording or screenshots
from an unexecuted browser test would misrepresent validation.

For existing installations, follow [upgrade.md](upgrade.md). New local settings have defaults, and the normal
PowerShell commands remain `npm ci`, `uv sync --frozen --python 3.14`, backend uvicorn, and `npm run dev:web`.
