# Architecture

Issue #2 completes the local workflow in one user-authorized expansion. ADR 0002 records the default portable
profile and the optional infrastructure profile. It supersedes Issue #1's liveness-only behavior.

## Components

| Layer | Default local profile | Infrastructure profile |
|---|---|---|
| Web | Next.js App Router, typed React workspace, CSS variable themes | Same web app |
| API | FastAPI with Pydantic input/answer contracts | Same API |
| Metadata | SQLite with foreign keys, WAL, Alembic | PostgreSQL with pgvector, GIN FTS, HNSW, forced owner RLS |
| Objects | Opaque-key private files | Private Docker volume shared by API and worker |
| Jobs | Bounded two-thread dispatcher; parser processes | Celery/Redis, same job processor |
| Retrieval | BM25-like lexical ranking, hashing vectors, deterministic RRF, overlap rerank | PostgreSQL FTS/pgvector plus the same fusion |
| Optional models | Sentence Transformers embeddings, CrossEncoder reranking, Ollama/Groq/Gemini/OpenAI/Anthropic | Same adapters |
| Observation | Content-free request IDs/logs and low-cardinality Prometheus counters | Same; external collection can be added |

All browser private-data traffic uses the same-origin Next.js proxy. It forwards only the cookie, CSRF,
content type, origin, and accept headers plus the server wrapper’s sanitized client address and optional internal proxy secret. Browser-supplied forwarding headers are replaced; provider secrets stay server-side.
Both processes load the root .env.

## Persistence

The relational model contains users, auth_sessions, documents, document_versions, ingestion_jobs, pages,
passages, answer_runs, answer_documents, citations, feedback, evaluation_runs, audit_events, and object_deletions.

Page.spans is an ordered JSON source-span map; a span carries canonical character offsets and a normalized
top-left word box. Passage.start/end map passage text into that immutable page text. The v1 implementation
uses this compact representation rather than separate source_elements/passage_source_spans tables.

Vectors carry their model/revision/dimension identity (the fixed hashing identity remains `hashing-v1-384`). Mixing an existing index with a different configured model is rejected until
reindexing. Version replacement supersedes old versions; old jobs cannot restore them. Related answer
history is removed on replacement/reindex/delete rather than preserving misleading stale citations.

## Accounts and isolation

scrypt password hashes use random salts. Only a SHA-256 digest of each random session token is stored.
Sessions are time-limited, revocable, and rotated by login/refresh. Cookies are HTTP-only and SameSite=Lax;
a separate CSRF value must match the stored digest on authenticated mutations. Origin checks also apply.

Application resource queries filter by owner. PostgreSQL adds FORCE ROW LEVEL SECURITY for each
document-derived table; the runtime role has neither superuser nor BYPASSRLS privileges.
An explicit transaction-local owner context is reinstalled after each commit. Identity lookup tables
have their own server-side session lookup and are not included in document RLS.
SQLite provides application isolation, not PostgreSQL row policies.

## Ingestion

Uploads are bounded before multipart parsing, validated by signature/extension/MIME, hashed, assigned opaque
keys, and committed with a pending job before dispatch. Jobs use leases, conditional state transitions,
version locks, and replacement of prior derived rows. An API maintenance thread periodically recovers pending/expired ingestion and evaluation jobs for each owner,
using owner-scoped sessions. Document-list requests retain an additional recovery trigger.

Parsers run in a separate process with a wall-clock timeout, maximum pages/text/image pixels, a sanitized
environment, and a Linux address-space ceiling. PDFium calls are never run concurrently in threads.
Native PDF words retain source boxes; images/scans use Tesseract boxes. PDF rotation is normalized in both
extraction and render output. HTML active elements are removed, and HTML/Markdown are displayed as text,
not trusted browser markup.

PDF/image pages are rendered in isolated processes on first access and cached under private opaque object keys; text pages are rendered from the same font
metrics used for word boxes. This release uses server-rendered PNG pages rather than PDF.js, which makes
one coordinate path serve native PDFs, OCR images, and text pages. Rendering is bounded and not a substitute
for a fully hardened multi-tenant document sandbox.

## Answers

Lexical and vector lists are generated independently, then fused using 1/(k+rank) RRF with deterministic ID
tie breaking. The optional rerank pass acts on the fused shortlist. YAML holds the candidate/fusion/chunk settings and is loaded once per process. PostgreSQL fetches top-k rankings in SQL before loading shortlist text. SQLite keeps bounded per-version immutable snapshots, with token counts and BM25 document-frequency statistics persisted at indexing time.

Extractive answering selects query-matching sentences. It makes no language-model call.
Provider generation runs after the retrieval transaction closes. A short second transaction locks selected documents/versions in order, rechecks version IDs and index revision tokens, validates citations, and saves answer links atomically.
Gemini returns factual claims with numbered excerpt references, which the backend resolves to exact source
text. Other providers return factual claims with source quotes. Every cited passage must be
in the retrieved set, owned, current, within range, and resolvable to boxes. Invalid output is withheld atomically.

EXACT_QUOTE means the claim is verbatim extracted text. NOT_VERIFIED means structural checks passed but semantic
entailment is unverified. Neither retrieval nor exact matching establishes a complete answer.

## Evaluation and operations

The 40-case synthetic dataset and 27 corpus documents are checked in. UI evaluation runs are submitted to the existing dispatcher and polled. The evaluation CLI uses the production ingestion/retrieval
interfaces in an isolated temporary database and records actual metrics/configuration/platform information.
Human answer correctness and entailment-based citation metrics remain null without labels.

Logs omit request bodies, prompts, questions, emails, source contents, answers, keys, and exception details.
Prometheus counters contain HTTP method and status only. Request IDs allow correlating an error without
printing document data. Audit events retain action names, not deleted document content.


## Schema and cleanup lifecycle

Revision 0001 contains frozen Alembic table definitions and its original RLS policies. Revision 0002 adds
render cache keys, index revision/statistics, evaluation job state, answer-document links, and the cleanup
queue. It backfills existing rows without resetting account or source data.

Document deletion commits metadata removal and queued object keys together. A best-effort immediate drain
and periodic maintenance delete queued objects; errors retain the queue rows for retry. Cached page images
are reused by both full-page and citation-crop routes and invalidated on reindex, supersession, or deletion.
