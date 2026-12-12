# Validation record

## GitHub source release — December 7, 2026

| Check | Result |
|---|---|
| Full and production-only npm audits | Zero known findings |
| Full Python lock and default runtime audits | Zero known findings; 104 and 58 packages audited respectively |
| Backend on Python 3.14.10 | 121 tests passed, two PostgreSQL tests skipped; Ruff and mypy passed |
| Web on Node 24.22.3 | 38 tests passed; formatting, lint, both type checks, and production build passed |
| Production web runtime | The HTTP smoke test passed with only runtime npm dependencies and the same web files selected by the Dockerfile |
| Synthetic evaluation without Git installed | All four modes ran and reported no Git revision |
| Compose config | Validated with Compose v2.40.2; shared volume only on API/worker, loopback ports, cloud keys only on API |
| Repository hygiene | 20 protected paths checked |

The production HTTP check uses the built Next server and a local FastAPI backend. It exercises
sessions, document upload, citations, and evaluation without launching a browser. Real Docker
containers, PostgreSQL integration, native Windows, viewport/browser tests, and paid-provider
traffic were not run for this release. Package advisory checks do not cover operating system
packages or every native component shipped inside a wheel.

## Earlier release checks

The records below refer to prior archives, dependency versions, and Compose configurations.

## Next.js security update — November 21, 2026

- The previous archive pinned Next.js 16.4.2. On this date the production npm audit grouped
  seven Next.js advisories under one moderate package finding. The fixed archive pins Next.js
  and its ESLint plugin to 16.4.6, the stable npm release at the time of testing. See the
  [16.4.5 security release notes](https://github.com/vercel/next.js/releases/tag/v16.4.5).
- The updated lockfile reported zero known findings in both the full and production-only
  npm audits. Windows SWC packages are present at the updated version in the lockfile.
- Clean installs with npm 11.9.0 and 11.19.1 passed on Linux with Node 24.22.3. Lint, formatting,
  TypeScript checks, all 37 frontend tests, and the production build passed. The built frontend also passed the HTTP
  proxy smoke test with a real local backend: private sessions, uploads, citations, and evaluation.
  This was not a native Windows or browser viewport test.

## Gemini request reliability — November 14, 2026

- The previous answer route returned the reported generic error for a simulated connection failure
  and for a Gemini response containing null candidate content.
- The updated adapter passed 46 provider cases, including transport and certificate failures,
  missing usage data, malformed responses, key and project access checks, model metadata GET,
  generation limits, rate-limit notices, and exact citations. Tests mock the provider HTTP requests.
- Python 3.14.10 on Linux: 109 backend tests passed, two optional PostgreSQL tests skipped; 88.00%
  combined coverage. Ruff lint/format and mypy passed. The Compose configuration and repository
  hygiene also passed static checks. Frontend source and npm/Python lockfiles are unchanged.
- The Windows trust selection was simulated. The user's Windows machine and live Gemini account,
  network, and quota were not available for verification. Use the metadata check in
  [cloud-providers.md](cloud-providers.md#check-the-gemini-key-and-model) before trying a live answer.

## Frontend dependency security update — November 11, 2026

The previous lockfile reproduced **15 npm findings (11 moderate, 4 high)** with the full audit and
**0** with development dependencies omitted. The findings came from lint and test dependencies and
the packages that depend on them. The updated lockfile reported **0** in both scans on this date.
An npm audit covers known advisories in the npm tree; it is not a security certification.

The locked fixes include `minimatch` 11.0.1, `brace-expansion` 5.0.12, `vitest` and `@vitest/mocker`
5.0.3, `vite` 8.3.8, `undici` 8.12.4, and `zod` 4.6.7. A clean `npm ci` with Node 24.22.1/npm
11.9.0 installed the new lockfile. The only installed copy of `minimatch` was 11.0.1.
Formatting, lint, both TypeScript checks, all 37 frontend tests, and the Next production build passed.
The production HTTP proxy smoke test passed with a local Python backend and no cloud keys. This
verification ran on Linux; no native Windows installation or public deployment is claimed.

## Windows indexing fix — November 11, 2026

- Reproduced the `charmap` error from the previous parser using a strict CP1252 pipe on Linux.
  A native PDF with non-ASCII text and a text source containing `U+FFFE` both failed before the fix.
- Both now index through the actual parser subprocess and retain their text and exact citation offsets.
  A previously failed PDF also reindexed via the retry endpoint with the same version and original bytes.
- Python 3.14.10: **93 backend tests passed**, including the native PDF and Tesseract OCR tests;
  two optional PostgreSQL tests skipped. Coverage: 88.12%. Ruff and mypy passed.
- The Windows code page was simulated; these checks did not run on a Windows machine.

## Groq/Gemini update — October 22, 2026

Executed on Linux, Node 24.19.0/npm 11.9.0 and Python 3.14.8. No live provider key or remote CI
execution was used. Dependencies are unchanged by this update.

| Check | Result |
|---|---|
| Ruff lint/format and mypy | Passed; 45 application Python files checked |
| Backend suite | 91 passed; 2 optional PostgreSQL tests skipped |
| Backend combined coverage | 88.12%; minimum 80% |
| Provider feature tests | 30 passed: HTTP contracts, server-only keys, enablement, malformed output, exact citations, quota errors, retry metadata, auth/session separation, no failed-answer persistence |
| Frontend DOM interaction tests | 37 passed across 12 files |
| Frontend limit handling | Question retained, persistent notice, countdown expiry, manual fallback, per-provider delays, dismissal cannot bypass cooldown, unknown reset times |
| ESLint, TypeScript, Prettier | Passed; separate browser-suite TypeScript check also passed |
| Next production build | Passed |
| Production proxy HTTP integration | Passed with built Next server and real uvicorn API, including extractive ask/citation/history/evaluation/delete |
| Retry-After forwarding | Passed in proxy unit test; HTTP status, safe error details, and header preserved |
| Compose source | YAML parsed; Groq/Gemini settings reach only API, not web/worker/setup services |
| Repository hygiene | Passed for 16 protected paths |

Groq/Gemini HTTP responses, usage, exhausted credits, quota metadata and model replies are deterministic
mocks. Real account credentials, live service compatibility, billing/free eligibility and model answer
quality are unverified. The production HTTP integration uses extractive mode and Playwright's API
request client; it does not launch a browser or execute the React UI. Frontend feature interaction
checks run in jsdom. No new visual-browser QA is claimed. Existing PostgreSQL/container and Windows
execution limitations below still apply.

## Prior review validation — October 20, 2026

Executed against the uploaded refreshed project plus the review changes. Runtime: Linux,
Node 24.19.0/npm 11.9.0, Python 3.14.8. No remote CI execution is claimed.

| Check | Result |
|---|---|
| Locked npm / uv installs | Passed |
| ESLint, TypeScript, Prettier | Passed; separate browser-suite TypeScript check also passed |
| Frontend DOM interaction tests | 25 passed across 11 files |
| Next production build | Passed |
| Ruff lint/format and mypy | Passed; 44 application Python files checked |
| Backend suite | 61 passed; 2 optional PostgreSQL tests skipped |
| Backend combined coverage | 87.58%; minimum 80% |
| Production proxy integration | Passed against built Next custom server + real uvicorn API, fresh isolated database |
| Native/rotated PDF and real OCR fixtures | Passed in the backend suite |
| Source-change races | Delete/retry/replacement during generation cannot persist a stale answer |
| Delete commit failure | Files and metadata preserved after injected transaction failure |
| Cleanup outage | Failed object deletion remains durably queued and succeeds on retry |
| Page render cache | Full-page/crop requests reuse one render; reindex invalidates it |
| Embedding dimensions | Deterministic mocked 8-dimensional model stored/retrieved on SQLite; mismatches rejected |
| Existing database upgrade | Frozen 0001 upgraded to 0002 with account/source/answer rows preserved and links/statistics backfilled |
| Evaluation | Four modes, 40 cases, 27 documents, per-case records, abstention and bootstrap intervals |
| Evaluation reproducibility | Quality metrics/intervals identical across fresh fixture databases; stable fixture passage IDs |
| npm production audit | Zero known vulnerabilities reported |
| Compose source | YAML parsed; 8 services and internal-token configuration checked |
| Credential scripts | New setup and existing-token upgrade tested in a temporary copy; existing credentials preserved; repeat run unchanged |
| Repository hygiene | 16 protected paths checked |

The HTTP integration covers cookie/CSRF preservation, upload/index, ask, citation offsets, private PNGs,
evidence crops, summary/detail history, background evaluation polling, and deletion through the actual
Next proxy. It uses Playwright's API request client and requires no Chromium binary. It does not verify
browser layout or execute the React UI.

## Current measured hashing results

Dataset: `northstar-retrieval-challenge-v2`. The raw manifest, confidence intervals, per-question reference
ranks, corpus/config hashes, and timings are in `evals/results/reference/offline-v2.json`.

| Mode | Recall@5 | Recall@10 | MRR | Unanswerable abstention |
|---|---:|---:|---:|---:|
| lexical | 0.750 | 0.750 | 0.734 | 0.250 |
| vector | 0.750 | 0.781 | 0.732 | 0.250 |
| hybrid | 0.750 | 0.781 | 0.753 | 0.250 |
| hybrid_rerank | 0.750 | 0.781 | 0.753 | 0.250 |

Recall/MRR use 32 answerable cases. Abstention uses 8 unanswerable cases. The default answerer declines only
2 of those 8; it often returns a related sentence without answering the requested fact. These limitations
are retained in the results. None of these measurements establishes general correctness or superiority.
The old `offline.json` / `semantic.json` files are historical six-case results on a different dataset.

## Supplied but not executed here

- Playwright viewport tests for desktop/mobile, light/dark OS preference, registration, indexing, asking,
  citation text/page highlights, history, and persistent theme choice. Test discovery passed. Chromium
  installation failed because the download endpoints returned HTML instead of browser archives. No current
  visual-browser QA, screenshots, or recording is claimed.
- Actual PostgreSQL/pgvector, Redis, MinIO, and Celery containers. Docker is unavailable. Two opt-in tests
  exercise runtime RLS and non-384 PostgreSQL retrieval when a real service is configured; CI includes them.
- Live OpenAI/Anthropic/Ollama generation or a newly downloaded semantic model. Provider HTTP/schema contracts
  are mocked. The non-384 fixture model is deterministic test data, not a trained semantic-quality result.
- Windows execution and a second Python runtime. Commands are documented for PowerShell and Python 3.14;
  the CI matrix retains 3.12/3.14 but was not run remotely in this handoff.
- GitHub push, public deployment, or a manufactured commit history.

The supplied earlier validation records remain in [validation-history.md](validation-history.md). Their
historical browser/model results are not evidence for the current code.
