# Contributing

## Work on Issue #2

Use an existing Issue #1 checkout if you already committed it. Stop both servers, create
`feat/002-complete-workspace`, and apply the new source while retaining your existing .git, .env, and
private data. Files intentionally removed/replaced in this release are listed in docs/issue-2.md.
After updating Next.js dependencies, delete the generated apps/web/.next directory before building;
an old Turbopack cache from Issue #1 can be incompatible with the patched framework.
Do not overwrite .env with .env.example after you have configured it.

If starting from the archive, initialize your own repository and create a genuine first commit.
No Git metadata or invented history is included.

Run the README checks before committing. Python uses Ruff and mypy; TypeScript/CSS use ESLint and Prettier.
Tests must exercise behavior, ownership, and failure boundaries. Keep paid APIs out of tests.
Use clear Conventional Commit messages for changes you actually reviewed. Do not backdate activity.

## Suggested review groups

1. Persistence/accounts and migration boundaries.
2. Upload/parser/job state and deletion.
3. Retrieval/provider/citation contracts.
4. Workspace/theme/evidence interaction.
5. Evaluation, infrastructure, and setup documentation.

These are review groups, not a requirement to manufacture five commits after the fact.

## GitHub

Create the actual Issue #2 and link it in a PR. Verify your remote URL before pushing.
The project does not know your account/organization and has not pushed to GitHub.

Suggested PR title: `feat: complete the private evidence workspace with document ingestion and cited answers`.

Describe the final behavior, executed checks, remaining optional verification, and design decisions.
Avoid claiming independent accuracy results from the six-case smoke corpus.
