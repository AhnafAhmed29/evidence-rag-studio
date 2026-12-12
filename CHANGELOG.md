# Changelog

## GitHub source release hardening (2026-12-07)

- Updated and audited the npm and Python dependency locks. Added minimum safe versions for the
  affected Python transitive dependencies and refreshed the npm toolchain overrides.
- Removed the archived MinIO build. The optional Compose setup now shares a private document volume
  between API and worker and uses a separate project name to preserve previous deployments' data.
- Built the web runtime from production dependencies only. Limited the web launcher's root dotenv
  imports to its proxy settings and narrowed the backend image's build inputs.
- Pinned CI actions, added full-lock audit checks and Dependabot configuration, and refreshed the
  README, setup, upgrade, and publishing guides.

## Gemini citation update (2026-11-22)

- Gemini selects numbered excerpts instead of retyping PDF text. The backend resolves those references
  to exact quotes and page boxes, including when identical sentences occur more than once.
- The generation diagnostic checks a synthetic citation, and unexpected upstream failures include
  the HTTP status without exposing the provider response.

## Unreleased — Next.js security update (2026-11-21)

- Updated Next.js and its ESLint plugin from 16.4.2 to stable 16.4.6, which includes the
  security fixes released in 16.4.5. Regenerated the npm lockfile, including the Windows SWC
  packages. React and the Python dependencies keep their existing versions.

## Unreleased — Gemini request reliability (2026-11-14)

- On Windows, Gemini requests trust the system certificate store unless an explicit HTTPX CA
  configuration is set. HTTPS certificate and hostname checks remain enabled.
- Gemini connection, timeout, model, project, and incomplete response failures now provide specific
  guidance without exposing upstream content or ending the local session. Valid answers with missing
  token metadata are accepted; blocked or malformed answers are never saved.
- Added a model metadata check, a configurable generation token cap, and low thinking for the two
  supported Flash models that normally default to medium. Requests still use one call per attempt.
- Clarified the four local retrieval modes in the development guide.

## Unreleased — Frontend dependency security update (2026-11-11)

- Updated the linting and test dependency tree to address npm audit findings in `minimatch`,
  `brace-expansion`, `vitest`/`@vitest/mocker`, `vite`, `undici`, and `zod`. Next.js and React keep their
  existing versions. The root override selects `minimatch` 11.0.1 while the lint tools request v10.
- CI now audits development dependencies as well as the production tree.

## Unreleased — Windows document indexing fix (2026-11-11)

- Fixed the `charmap` failure when the parser sends extracted text through a Windows stdout pipe.
  The worker escapes non-ASCII characters in its JSON response, preserving text and citation offsets.
- Added regression coverage for a native PDF with non-ASCII text and a text source containing
  `U+FFFE` under a forced Windows code page. Previously failed files can be retried in place.

## Unreleased — Groq and Gemini (2026-10-22)

- Added opt-in Groq strict JSON-schema and Gemini generateContent adapters with server-only keys/models,
  usage metadata, existing citation validation, and capability-driven answer selection.
- Added structured, sanitized API limit/quota errors, Retry-After/Google RetryInfo support, a persistent
  in-app notice with countdown, question retention, and a manual local extractive option.
- Provider authentication/configuration errors no longer masquerade as local session expiry. No automatic
  cloud retries or silent fallback. No reset time is guessed when upstream metadata is missing.
- Added mocked provider, citation, proxy, and UI regression coverage plus a dedicated VS Code setup guide.

## Unreleased — Review hardening (2026-10-20)

- Preserved the refreshed interface; added complete menu keyboard controls, mobile drawer focus management,
  verified page-offset highlights, partial-OCR warnings, and asynchronous evaluation progress.
- Snapshot/recheck answer transactions, per-account/proxy-aware auth limits, SQL-first PostgreSQL ranking,
  bounded SQLite caches, indexed answer links, and summary/detail history endpoints.
- Durable post-commit object cleanup, cached private page renders, frozen migration 0001 and additive 0002,
  configurable semantic embedding dimensions, and periodic owner-scoped recovery.
- Expanded evaluation to 40 authored cases over 27 documents with abstention diagnostics and confidence
  intervals; retained actual default-profile weaknesses in exported results.
- Added production proxy/Playwright CI smoke tests, upgrade instructions, and recommendation-by-recommendation
  implementation notes. Browser download limitation and unexecuted infrastructure checks are explicit.

## Previous interface refresh

- Redesigned the web interface: neutral ink-led surfaces, bundled IBM Plex type, and amber reserved for
  evidence so citation chips, page highlights, and the cited passage read as one thread.
- Text sources open in Text view with the cited quote marked; PDFs and images keep the page render.
- Session expiry returns to sign-in with an explanation instead of failing silently.
- Drag-and-drop upload, an accessible actions menu, account menu, auto-dismissing notices, and
  responsive library/source drawers below 1280 px and 1024 px.
- Theme follows the operating-system preference until the user chooses one.
- Removed the unused Issue #1 service-status component and the Tailwind/PostCSS toolchain it alone used.
- Frontend tests: 20 (adds text highlight, session expiry, drop upload, menu, and API helper tests).

## 1.0.0 — Issue #2

- Complete private document/question/evidence workflow with persistent accounts and owner isolation.
- Versioned uploads, native extraction, OCR, asynchronous jobs, retries, and deletion.
- Four retrieval modes, optional trained models, provider adapters, exact citations, and evidence crops.
- Responsive research workspace, persistent light/dark themes, history, feedback, and evaluation notebook.
- Python 3.14 default, optional infrastructure profile, CI, and expanded beginner documentation.

## 0.1.0 — Issue #1

- Reproducible monorepo, tested liveness API, safe health proxy, and initial quality gates.
