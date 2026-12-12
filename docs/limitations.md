# Release boundaries

This is a complete local research workflow with optional infrastructure/model adapters.
It is not a production security certification, an accuracy claim, or an enterprise deployment.

- Hashing vectors are deterministic token features, not semantic embeddings. The default overlap reranker
  is not a cross-encoder. The optional semantic extra enables actual trained models.
- Extractive mode quotes source sentences. It can return incomplete or merely related text. It is not
  generative reasoning. An Ollama/Groq/Gemini/OpenAI/Anthropic provider enables synthesis but can still be wrong.
- Citation validation establishes exact authorized source locations. Generated claims are NOT_VERIFIED
  for semantic entailment. Human correctness/citation metrics remain unmeasured.
- OCR depends on Tesseract and installed language packs. Recognition/layout quality can be poor.
  Native visual embeddings, table understanding, chart reasoning, and automatic vision descriptions are
  not implemented; images are searchable through OCR text only.
- PDF layout order can be ambiguous, especially in complex multi-column papers. Reading order and OCR
  confidence are not guarantees. Highlights are word-level, and text views use canonical extracted text.
- Authorization is owner-only. Sharing/grants, OAuth, email verification, and password recovery are not exposed.
- The local profile's rate limiter is process-local. The infrastructure profile uses Redis. Horizontal scaling,
  distributed identity, high availability, backups, encryption at rest, malware scanning, and Internet-facing
  abuse protection require deployment work.
- Parser subprocesses, limits, and environment filtering reduce risk. They are not a complete OS/container
  sandbox. Windows has timeout/size bounds but not the Linux address-space ceiling.
- Readiness checks database/storage/broker availability; worker health is separate in Compose.
  A periodic API maintenance thread recovers pending/expired jobs and retries durable object cleanup. Each protected query uses its owner context; no privileged RLS bypass is used.
- Deletion commits removal of document/answer rows and a durable object-cleanup queue together. Objects are removed immediately when storage is healthy; outages leave inaccessible objects queued for a later retry. It does not erase
  browser copies, external provider retention, backups, or previously exported files.
- The 40 synthetic evaluation questions are an engineering check, not an independent benchmark.
  Latency is machine/profile dependent. Reference-text match is not human correctness.
- Provider adapters have mocked contract tests. Live paid calls are not part of CI. Cost estimates remain
  unknown for paid providers because no potentially stale pricing table is invented.
- API-limit notifications appear after a provider reports a failure. They cannot predict quota used elsewhere
  or monitor billing balances. Retry countdowns require explicit provider metadata and do not guarantee
  that every limit has reset. Workspace-session cooldowns are not a server-side quota enforcement layer.
- Docker, actual model downloads, browser automation, and Windows execution must be distinguished from unit
  and local integration tests. See the generated validation record for this handoff.
- Public hosting, domain setup, and GitHub pushes are not performed. The archive contains source and
  instructions, without environments, keys, private data, models, generated caches, or Git metadata.


- A PDF with some unreadable pages can be indexed partially. `OCR_UNAVAILABLE` pages and document warnings
  explicitly identify incomplete searchable content; the viewer retains the original page. Entirely unreadable
  files still fail with OCR setup guidance.
- Chunks prefer sentence boundaries within each page. Cross-page sentences are still separate because a
  citation currently maps to one original page. Multi-page span stitching requires a richer citation contract.
- SQLite caches are process-local and bounded; very large versions that exceed the cache budget are queried
  without being retained. PostgreSQL ranks in SQL and loads only shortlisted passage text. Both profiles
  reject mixed model/dimension identities until the affected documents are reindexed.
- `ERS_EMBEDDING_DIMENSIONS` supports configured model widths from 1 to 4096; hashing remains fixed at 384.
  PostgreSQL's shipped HNSW expression index covers 384-dimensional rows. Other widths use exact search until
  an administrator adds a matching partial expression index. This is not automatic multi-model routing.
- The Node wrapper records its TCP peer. If you put another reverse proxy in front, its address is the peer;
  an authenticated ingress integration is needed for end-user IP attribution. The per-account limiter remains
  independent of IP headers. No browser-supplied forwarded chain is trusted.
- The 409 registration response reveals that an email is registered. This local-account tradeoff is documented;
  public deployments should consider uniform responses and account recovery/verification.
- Ambiguous/malformed citations still reject the entire generated answer. No claim-dropping or guessed source
  positions are used. The UI gives actionable recovery guidance instead of saving a partially validated answer.
