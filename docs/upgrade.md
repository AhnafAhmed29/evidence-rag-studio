# Upgrade the refreshed project in VS Code

Python 3.14 and Node 24 remain supported. There is no default testing account: register on a fresh
installation, or use the account already stored in your existing database.

## Upgrade to the December source release

For the local VS Code setup, stop both servers, back up your private `.env` and `data/`, and
apply the new source files together. You can also extract to a new folder and move your backed-up
`.env` and `data/` into that project. Keep any Git history in your existing checkout. These
dependency changes do not require reindexing or rotating a key. In PowerShell:

```powershell
# From the project root
npm.cmd ci
cd services\backend
uv sync --frozen --python 3.14
```

Start the two servers as shown in [the README](../README.md#run-locally). The web launcher now
reads only its two proxy settings from the root dotenv file.

For the old Docker profile, follow [the separate storage migration guidance](docker.md#upgrade-from-the-former-minio-profile)
before trying to reuse data. The new project and volumes are separate by default.

## Apply the Gemini citation update

If your Gemini command-line check passes but the web app reports a citation error, stop the backend
with **Ctrl+C**. Replace these four files from the ZIP in your existing project:

- `services/backend/app/citations/resolve.py`
- `services/backend/app/generation/gemini.py`
- `services/backend/app/generation/providers.py`
- `services/backend/app/schemas/workspace.py`

Keep your root `.env`, indexed documents, Python environment, and frontend. If you haven't applied
the HTTP diagnostics update below, copy `services/backend/app/generation/errors.py` too. Restart the
backend and refresh the browser. No database migration, reindex, or dependency reinstall is needed.
The updated `--generate` check sends one synthetic request and also checks the sampled citation ID.

## See the upstream Gemini response code

If you already applied the Gemini access update, replace only
`services/backend/app/generation/errors.py` to see the upstream HTTP code for unexpected Gemini
responses. The diagnostic and answer screen show the code without showing the provider response
body. No dependency reinstall is needed. Restart the backend for the change to take effect.

## Apply the Gemini access update

If you already use the Next.js 16.4.6 archive, stop the backend with **Ctrl+C** and replace these
three files from the new archive in your existing project:

- `services/backend/app/generation/errors.py`
- `services/backend/app/generation/gemini.py`
- `services/backend/app/generation/providers.py`

Keep your root `.env`, indexed data, and Python environment. No dependency reinstall or reindex
is needed. Follow [the Gemini setup checks](cloud-providers.md#check-the-gemini-key-and-model)
before restarting the backend. The frontend can stay running.

## Apply the Next.js security update

The project now pins Next.js and its ESLint plugin to **16.4.6**. This stable release includes the
[security fixes in 16.4.5](https://github.com/vercel/next.js/releases/tag/v16.4.5).

If you already use the Gemini-fix version, stop the frontend with **Ctrl+C**. Copy the updated
`package-lock.json` and `apps/web/package.json` from the archive into the matching paths in
your existing project. Keep your root `.env`, `data/`, and Python environment.
Run these commands in the VS Code PowerShell terminal at the project root:

```powershell
npm.cmd ci --no-fund
npm.cmd ls next --workspace "@evidence-rag-studio/web"
npm.cmd run dev:web
```

The version check should report `next@16.4.6`. npm installs the version in the lockfile into
the project. You do not need a global Next.js installation, a VS Code extension, or a Python
reinstall. The backend can stay running. If your installation predates the Gemini fix, follow
the full upgrade steps below to get all earlier changes as well.

## Apply the Gemini reliability update

If you are already on the frontend security update, stop the backend and copy these files from the
new archive to the same paths under your existing `services/backend` folder:

- `app/core/config.py`
- `app/generation/errors.py`
- `app/generation/gemini.py` (new)
- `app/generation/providers.py`

Keep your `.env`, data directory, and Python environment. No reinstall, database migration, or
reindex is required. Open a PowerShell terminal in `services/backend`:

```powershell
.\.venv\Scripts\python.exe -m app.generation.gemini
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

The first command checks your Gemini key and model metadata; run it if using Gemini. It does not
generate an answer. The second starts the backend. Keep the existing frontend running and refresh its
page. For a fresh folder or an older version, follow the full installation steps below instead.

## Apply the frontend dependency security update

If you already run the PDF-fix version, stop the web server. Copy `package.json`, `package-lock.json`,
and `apps/web/package.json` from the security update over the same paths in your project. Replace all
three together. From the project root in PowerShell:

```powershell
npm.cmd ci --no-fund
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd run dev:web
```

The install rebuilds `node_modules` from the new lockfile. Keep your root `.env`, `data/`, and backend
virtual environment. `--no-fund` hides optional sponsorship notices; npm still audits dependencies.
The reported findings were in the lint and test toolchain, so this update does not require any new
Python packages, database migration, paid account, or API key.

## Apply the Windows PDF indexing fix to a working installation

If you already run the Groq/Gemini version, stop the backend and copy
`services/backend/app/ingestion/extract.py` from the fixed archive over the same file in your
existing project. Keep your `.env`, `data/`, and virtual environment in place. The fix adds no
dependencies or database migrations. Restart the backend, refresh the web app, and choose
**⋯ → Reindex / retry** beside the failed PDF. There is no need to upload it again. If you use the
Compose profile, rebuild and restart the API and worker so both use the updated parser.

## Keep your existing work

1. Stop both VS Code terminals with **Ctrl+C**. Stop any worker using the same database.
2. Back up the old `.env` and `data/` directory **outside the project** before starting the new backend.
   If `.env` specifies a custom `ERS_DATA_DIR` or `ERS_DATABASE_URL`, back up that actual location instead.
   SQLite's `evidence.db`, `evidence.db-wal`, and `evidence.db-shm`, when present, belong together; stopping
   the application before copying avoids an inconsistent backup.
3. Extract the revised ZIP into a new directory. Copy the old root `.env` and complete `data/` directory
   into the new `evidence-rag-studio` root. Do not copy `.venv`, `node_modules`, or `.next`.
4. In VS Code choose **File → Open Folder** and open that new project root, containing `apps`, `services`,
   `scripts`, and `docs`. Do not open only `services/backend`.
5. Keep existing `.env` values. New local settings have defaults; `.env.example` documents them. There is
   no need to replace your configuration or recreate your account.

## Install and run on Windows PowerShell

Terminal 1, initially in the project root:

```powershell
npm ci
cd services/backend
uv sync --frozen --python 3.14
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

Using the venv's executable directly works even when PowerShell blocks activation.
At startup, Alembic upgrades revision `0001` to `0002`. The migration preserves account/source/answer rows,
backfills indexed answer links and lexical statistics, and adds cache and cleanup state. Do not delete
`data/` or run a database reset. If migration fails, keep the backup and inspect the backend terminal.

Select **Python: Select Interpreter → Enter interpreter path** in VS Code and choose
`services\backend\.venv\Scripts\python.exe` for IntelliSense, debugging, and tests.

Terminal 2, in the project root:

```powershell
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000). Sign in, open an existing source, ask a question, and
select a citation. The new npm scripts start a small Node wrapper so client-address headers are sanitized
before the Next proxy forwards them. Keep using these npm scripts.

For a fresh installation, copy `.env.example` to `.env` **once before running** these commands, then
create an account in the app. Never overwrite an existing `.env` during an upgrade.

Linux/macOS equivalents use `.venv/bin/python` and `uv sync --frozen --python 3.14`.
The full installation, OCR/model configuration, and troubleshooting guide remains in [development.md](development.md).

## Enable Groq or Gemini after upgrading

This feature adds no dependencies or database revision beyond the existing `0002` migration.
Add `ERS_GROQ_API_KEY`/`ERS_GROQ_MODEL` and/or `ERS_GEMINI_API_KEY`/`ERS_GEMINI_MODEL` to your
existing root `.env`, then restart the backend and refresh the frontend. Both values in a pair are
required. See [cloud-providers.md](cloud-providers.md) for model examples, key setup, and limit notices.

## What to check in the updated interface

- Light/dark mode follows the operating system until you choose a theme; your choice persists.
- Menus support arrow keys, Home/End, Escape, and return focus to their trigger.
- Mobile library/source drawers contain keyboard focus and close with Escape or the backdrop.
- Text highlights use the verified page offsets even when a phrase appears elsewhere on the page.
- Mixed PDFs can index readable pages while warning about pages with unavailable OCR. Install/check
  Tesseract and use **Reindex / retry** to include those pages later.
- Saved history loads summaries first and fetches the full answer when selected.
- **Evaluation → Run 40-case check** queues a background job. Return to the tab to see progress, actual
  recall/MRR, confidence intervals, and unanswerable-question abstention. JSON export includes per-case records.

The default answerer can return related text that does not answer a question. Source-location validation
is not an answer-quality guarantee; the expanded evaluation explicitly measures that limitation.

## Existing Compose installations

Retain and back up your existing credentials and both kinds of data. Before upgrading from a stack
that used MinIO, follow [the storage migration guide](docker.md#upgrade-from-the-former-minio-profile).
If your credentials file predates the internal proxy and metrics tokens, run
`python scripts/upgrade_docker_secrets.py`. It adds missing tokens without replacing credentials.
