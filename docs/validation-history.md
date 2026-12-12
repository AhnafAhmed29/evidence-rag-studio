# Supplied baseline validation records

These records came with the earlier project. They are retained as history; the current update was
verified separately in [validation.md](validation.md). Prior browser/semantic checks are not claimed to
have been repeated for the present revision.

# Validation record — Issue #2

## Interface refresh (2026-10-19)

Re-run after the UI refresh on Linux with Node 22.22 / npm 10.9 (Node 24 was not available in that
environment) and Python 3.13.16:

| Check | Result |
|---|---|
| ESLint / TypeScript / Prettier | Passed |
| Frontend tests | 20 passed across 8 files |
| Production build | Passed |
| npm production audit | 0 vulnerabilities (dev-only advisories in brace-expansion/braces remain) |
| Backend tests | 42 passed, 1 PostgreSQL test skipped, 87.4% coverage (backend unchanged) |
| Browser QA | Playwright/Chromium walk-through at 1440, 1100, and 390 px wide, light and dark: sign-up, sample, PDF and OCR upload, ask, citation highlight, evaluation, settings. No page errors |

The original Issue #2 record follows.


Executed in the handoff Linux environment on 2026-10-18.
The actual source is included; no GitHub Actions run or deployed service is claimed.

| Check | Result |
|---|---|
| Node / npm | 24.19.0 / 11.9.0 |
| Python | 3.14.8 default; 3.12.14 compatibility run |
| Locked npm install | Passed |
| ESLint / TypeScript / Prettier | Passed |
| Frontend tests | 17 passed across 8 files, including question → citation → source text |
| Production build | Passed with patched Next.js 16.4.2 after clearing the old generated cache |
| Ruff lint / formatting / mypy | Passed; 39 application Python source files checked |
| Backend tests | 42 passed; 1 PostgreSQL-specific test skipped |
| Backend coverage | 87.3% line/branch combined on a fresh Python 3.14 base install; minimum 80% |
| Native PDF geometry | Actual native and 90-degree rotated page boxes checked against rendered ink |
| OCR | Actual image, scanned PDF, and upload → OCR → answer/citation flow passed with Tesseract |
| Ownership/deletion | Cross-user resource access, exact citation checks, version invalidation, and hard deletion passed |
| Job safety | Retry/idempotency, stale-attempt fencing, and delayed superseded-version delivery passed |
| Semantic models | Actual 384-dimensional MiniLM embeddings and cross-encoder inference ran on CPU |
| Evaluation | All four modes ran on the six-case synthetic corpus for both offline and semantic profiles |
| npm production audit | Zero known vulnerabilities reported after targeted dependency updates |
| Python core dependency audit | No known vulnerabilities reported by pip-audit 2.10.1 |
| Repository hygiene | Protected environment/data/cache paths are ignored |
| Archive integrity / fresh extraction | Passed ZIP integrity and fresh extraction: locked installs, 42 backend tests, 17 frontend tests, production build, hygiene |

## Measured runs

evals/results/reference/offline.json and semantic.json contain actual raw/aggregate fixture records.
Both have Recall@5=1 and MRR=1 on these six simple cases across the four modes.
This verifies the small fixture workflow; it is not evidence of general retrieval/answer superiority.
The semantic run used CPU inference with OMP/MKL thread limits of 2; its manifest records model revisions,
configuration/fixture hashes, platform, package versions, and thread settings.

Human citation precision/recall, unsupported-claim rate, and answer correctness remain null.
Reference-text match is not a substitute for those judgments.

## What was not exercised here

- Docker is unavailable in the handoff environment. Compose YAML and source/configuration were checked;
  PostgreSQL/Redis/MinIO/Celery containers were not started.
- The real PostgreSQL RLS test is opt-in locally and configured as a dedicated CI job. It was skipped here.
- OpenAI, Anthropic, and Ollama adapters passed mocked HTTP/schema contracts. No live paid calls or
  actual Ollama generation was performed.
- Browser automation is unavailable in this managed environment. DOM interaction tests and a production
  build passed; no visual browser screenshot or manual viewport QA is claimed.
- Windows commands were written for the user's PowerShell/VS Code setup. Execution checks ran on Linux.
- The optional CPU Torch wheel has a +cpu local version that pip-audit cannot identify on PyPI.
  Its real inference ran successfully; the core Python audit has no such skipped package.
- GitHub Actions configuration is supplied but has not been executed remotely. No remote, push, PR,
  public deployment, or manufactured commits are included.

The earlier 100% coverage number described Issue #1's tiny health slice. This substantially larger
application has a different, honestly measured coverage boundary. Dependency audits describe current
known advisories, not a guarantee against every vulnerability.
