# Project review — October 2026

Scope: the complete Issue #2 source (backend, frontend, infrastructure, docs, tests). Baseline checks
re-run before changes: 42 backend tests (87.4% coverage), 17 frontend tests, lint, types, build.

## Verdict

The project is well built for a portfolio piece. Its strengths are things recruiters and reviewers rarely see
done properly:

- Ownership is enforced twice: query filters plus PostgreSQL `FORCE ROW LEVEL SECURITY`.
- Sessions use hashed tokens, CSRF digests, and origin checks.
- Parsers run in a separate process with a cleaned environment.
- Ingestion jobs use leases and attempt fencing.
- Citations are validated as exact quotes, and the docs say plainly what is and isn't measured.

The weaknesses are mostly about scale and robustness, not correctness. The frontend was the weakest
layer and has been redesigned (see CHANGELOG).

## Priority fixes (backend)

| # | Issue | Where | Why it matters | Suggested fix |
|---|---|---|---|---|
| 1 | Auth rate limit is effectively global | `auth.py:auth_limit`, Next proxy | The proxy doesn't forward the client address, so every sign-in attempt appears to come from 127.0.0.1. Thirty attempts per minute are shared by all users. | Forward `X-Forwarded-For` from the proxy and trust it only from the proxy (uvicorn `--proxy-headers --forwarded-allow-ips`). Also add a per-account key such as `auth:email:<digest>`. |
| 2 | Row locks held during model calls | `answers.py:ask` | `with_for_update()` on every selected version stays held while OpenAI/Anthropic/Ollama runs (up to 90 s). On PostgreSQL this blocks uploads, retries, and deletes for those documents. | Check readiness without a lock, run retrieval and generation outside the transaction, then validate and persist in a short second transaction that re-checks version state. |
| 3 | Retrieval loads the whole selected corpus every query | `retrieval/engine.py:retrieve` | All passages and their 384-float JSON embeddings are loaded into Python per question. On PostgreSQL the work is done twice (Python, then FTS/pgvector). Latency grows linearly with corpus size. | On PostgreSQL, skip the Python scoring and fetch only the top-k IDs. On SQLite, cache per-version vectors in memory (or use `sqlite-vec`) and compute BM25 statistics at index time. Read `retrieval.yaml` once, not per query or job. |
| 4 | Deletion order can lose files | `documents.py:delete_document` | Objects are deleted before the transaction commits. If the commit fails, the rows survive but the files are gone. | Commit first, then delete the objects, or record keys in a cleanup table that a sweeper processes. |
| 5 | Migration 0001 calls `Base.metadata.create_all` | `migrations/versions/0001_workspace.py` | Revision 0001 creates whatever the current models say. Any later model change silently alters what 0001 means. Existing databases then won't match. | Freeze 0001 as explicit `op.create_table` calls (use autogenerate once) and add new revisions for future changes. |
| 6 | One unreadable page fails the whole PDF | `ingestion/extract.py:pdf_pages` | A native PDF with one image-only page (a figure or cover) fails completely when Tesseract is missing. | Catch OCR failure per page, keep the page with `provenance="OCR_UNAVAILABLE"`, and show a warning instead of failing the document. |
| 7 | Each page view starts a subprocess | `page_image`, `citation_crop` | Every page and crop request starts Python and re-opens PDFium (~270 ms even for a tiny Markdown file). Paging through a 60-page PDF is slow. | Cache rendered PNGs per `(version_id, page)` in storage under an opaque key, and invalidate them on reindex or delete. |
| 8 | One ambiguous quote discards the whole answer | `citations/resolve.py:validate_answer` | A model quoting a short phrase that appears twice (for example "March 1") makes the whole answer fail with a 502. | Validate per claim: drop invalid claims and report how many were dropped, or resolve ambiguity with the position nearest the passage's other citations. |
| 9 | Embedding dimension hard-coded to 384 | `db/models.py:Passage.embedding` | Any model other than MiniLM-class models can't be used. | Make the dimension part of `embedding_id` and the migration, or store vectors in a separate table per model. |
| 10 | Evaluation can't tell modes apart | `evals/questions.json` | Every mode scores Recall@5 = MRR = 1.0, so the table shows no difference between modes. | Add 30–50 questions with paraphrases (where lexical retrieval fails), distractor passages, multi-document questions, and unanswerable questions (to measure abstention). Add bootstrap confidence intervals. |

## Secondary improvements

- **Passages stop at page boundaries.** Sentences that run across a page break are split. Add a small
  cross-page overlap or sentence-aware chunking (the regex split already exists in the extractive answerer).
- **Removing related answers is O(all answers).** `remove_related_answers` scans every answer's JSON. Add an
  `answer_documents(answer_id, document_id)` join table with an index.
- **`GET /answers` is heavy.** It returns 30 full payloads, including every candidate passage. Return
  summaries in the list and the full payload by ID.
- **Evaluation runs inside the HTTP request.** That's fine with hashing vectors, but slow with semantic models.
  Reuse the job dispatcher and poll.
- **OpenAI strict mode compatibility (unverified).** `RawAnswer.model_json_schema()` emits `minLength`,
  `maxLength`, and `maxItems`. Check those keywords against a live strict-mode call (mocks don't exercise the
  real schema validator), and strip unsupported keywords before sending.
- **`/metrics` is unauthenticated.** It only exposes counts, but bind it to an internal port or require a token
  in the infrastructure profile.
- **Registration reveals existing accounts.** A 409 confirms that an email is registered. That's acceptable
  for a local tool; document it, or switch to a uniform response if the app is ever exposed.
- **`capabilities.version` is hard-coded to `"1.0.0"`.** Use `app.__version__`.
- **Job recovery depends on the user.** Pending jobs are recovered only when that user lists documents. A
  periodic sweep at startup (local) or Celery beat (infrastructure) would remove that dependency.
- **CI doesn't run the browser.** Add one Playwright smoke test (sign up → sample → ask → citation) against
  `next build && next start` plus uvicorn.

## Frontend (addressed in this change)

| Before | After |
|---|---|
| Editorial serif/monospace style; most labels were 10–11 px uppercase with low contrast | IBM Plex Sans/Mono bundled offline, 14 px base, sentence case, WCAG-legible contrast |
| Text sources shown as an unreadable scaled page image | Text sources open in Text view with the cited quote marked; Page view still available |
| No link between an answer and its source | Amber is used only for evidence: the active claim, its citation chip, the page highlight, and the cited passage share one colour |
| Session expiry produced generic errors | A 401 from any private request returns to sign-in with an explanation |
| `<details>` menus stayed open | Accessible menu that closes on outside click, Escape, and selection |
| Upload only through a hidden file input | Drag and drop onto the library |
| Fixed three columns | Source viewer becomes a drawer below 1280 px, and the library becomes a drawer below 1024 px; tested at 390 px |
| Dead Issue #1 `ServiceStatus` and the Tailwind toolchain only it used | Removed, which means fewer dependencies |
| Theme defaulted to light | Follows the OS until the user chooses |

Tests went from 17 to 20 frontend tests (text highlight, session expiry, drag-and-drop upload, menu, and API
helpers).

## Portfolio framing

For a CV or README, lead with what is unusual:

> "Every generated sentence is validated against an exact, owner-scoped source offset and rendered as a
> word-level highlight on the original page; PostgreSQL RLS enforces tenant isolation independently of
> application filters."

Add a 30-second screen recording of the citation → highlight flow to the README. Once item 10 is done,
report the honest evaluation table.
