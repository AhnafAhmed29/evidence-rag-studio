# ADR 0001: Monorepo and Toolchains

- Status: Accepted
- Date: 2026-09-10
- Decision owners: Project maintainers

Historical Issue #1 decision. ADR 0002 supersedes the initial runtime/scope boundaries:
Issue #2 defaults to Python 3.14 and implements the complete local workflow.

## Context

Evidence RAG Studio requires a Next.js user interface and a Python/FastAPI
retrieval service that evolve through shared API contracts. The project must be
reproducible for contributors and reviewable issue by issue.

## Decision

Use one Git repository with:

- `apps/web` for the Next.js App Router application;
- `services/backend` for the FastAPI application and tests;
- npm workspaces and a root `package-lock.json` for JavaScript packages;
- `uv` and `services/backend/uv.lock` for Python packages;
- Python 3.12 and Node.js 24 as the initial declared runtimes;
- framework-specific quality tools invoked explicitly in CI.

ESLint 10.10.0 composes the TypeScript ESLint, React Hooks, and Next.js plugins
directly. The aggregate `eslint-config-next` 16.3.4 package currently brings in
React plugins that are incompatible with ESLint 10, so it is not used. This
keeps the linter on a supported release without dropping TypeScript, hook, or
Next.js framework checks; the aggregate configuration can be reconsidered when
its complete plugin set supports ESLint 10.

The web application reaches the backend through a same-origin Next.js route
handler. Provider, database, queue, and object-storage packages are deferred
until the issue that first needs each dependency.

## Alternatives considered

### Separate repositories

This permits independent releases but makes shared contract changes and a
single portfolio review harder. The current project does not need independent
release cadence.

### A RAG orchestration framework

LangChain or LlamaIndex could reduce initial wiring, but would obscure the core
retrieval and citation logic this repository is intended to demonstrate. No
current issue requires either dependency.

### Generate the complete application immediately

This would produce a large, weakly reviewable change with untested boundaries.
The project instead uses complete vertical issues with documentation and tests.

## Consequences

- Contributors need both the declared Node.js and Python runtimes.
- Frontend and backend checks remain separate and easy to diagnose.
- Cross-stack changes stay reviewable in one pull request.
- Each future infrastructure or AI dependency requires an explicit need and,
  when architecturally significant, another ADR.
