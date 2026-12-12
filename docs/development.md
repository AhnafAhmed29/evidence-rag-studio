# Run Evidence RAG Studio in VS Code

This guide uses native Windows PowerShell and Python 3.14. The frontend uses Node separately.
The default local profile does not require Docker, a GPU, paid API keys, or downloaded language models.

## 1. Confirm the screenshots

The supplied Issue #1 screenshots show the backend status as **Available**. That confirms the web-to-API
health connection. The white Preferences panel is a Next.js development control, not an app theme control.
Issue #2 replaces that foundation screen with the research workspace. Its sun/moon button changes the
application theme (the first visit follows your operating-system theme). Next.js development indicators are disabled in the new configuration.

## 2. Install software

Install VS Code, Git, Node.js **24.x** with npm **11.x**, and uv.
Keep your existing Python 3.14; you do not need to uninstall it.

Open PowerShell:

```powershell
node --version
npm --version
uv --version
```

If uv is missing:

```powershell
winget install --id astral-sh.uv -e
```

Close **all** VS Code windows after installation and reopen VS Code from Start.
If its terminal still cannot find uv, refresh that terminal's PATH:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
uv --version
```

## 3. Install VS Code extensions

Press **Ctrl+Shift+X**, search each ID, and install:

| Extension | ID | Purpose |
|---|---|---|
| Python | `ms-python.python` | Interpreter selection, Python debugging |
| Pylance | `ms-python.vscode-pylance` | Python completion and type hints |
| Ruff | `charliermarsh.ruff` | Python formatting and lint feedback |
| ESLint | `dbaeumer.vscode-eslint` | TypeScript/React lint feedback |
| Prettier | `esbenp.prettier-vscode` | Frontend source formatting |
| GitHub Pull Requests | `github.vscode-pull-request-github` | Optional PR workflow |

VS Code includes TypeScript support; no separate TypeScript extension is needed.
Jupyter is not needed. WSL and Docker extensions are optional, not required by this PowerShell guide.
You can also search **@recommended** in Extensions after opening the project.

## 4. Open the correct folder

Extract the Issue #2 ZIP into a new folder. Open **File → Open Folder** and choose the inner
`evidence-rag-studio` folder containing `package.json`, `apps`, `services`, `docs`, and this README.

Do not open only `services/backend`. Do not overwrite an existing `.git`, `.env`, or `data` folder.
If you already made commits for Issue #1, follow the upgrade instructions in CONTRIBUTING.md.

Open **Terminal → New Terminal**. Confirm the root files:

```powershell
Get-Location
Get-ChildItem
```

## 5. Create configuration and install the frontend

From the project root:

```powershell
Copy-Item .env.example .env
npm ci
```

Copy only once; keep later configuration changes in `.env`.
The backend loads the root `.env`. The web launcher reads only `BACKEND_INTERNAL_URL` and
`ERS_PROXY_SECRET` from that file. You do not need another file in `apps/web`.

## 6. Create the backend virtual environment

In the same terminal:

```powershell
cd services/backend
uv sync --frozen --python 3.14
```

uv discovers or installs a compatible Python 3.14 and creates `services/backend/.venv`.
The backend allows Python >=3.12,<3.15 and defaults to 3.14. The old 3.12-only constraint is gone.
Do not create another environment with `python -m venv venv`.

Activate it:

```powershell
.\.venv\Scripts\Activate.ps1
python --version
python -c "import sys; print(sys.executable)"
```

Expect Python 3.14.x and a path ending in `services\backend\.venv\Scripts\python.exe`.

If PowerShell blocks activation, you can still use the environment directly without changing policy:

```powershell
.\.venv\Scripts\python.exe --version
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

That runs the same virtual environment, even without a `(.venv)` prompt.

## 7. Select the interpreter in VS Code

Press **Ctrl+Shift+P → Python: Select Interpreter → Enter interpreter path → Find**.
Choose `services\backend\.venv\Scripts\python.exe`.
Open a new terminal after selecting it.

For Linux/macOS the path is `services/backend/.venv/bin/python`; activate it with:

```bash
source .venv/bin/activate
```

## 8. Start the backend

Terminal 1 must be in `services/backend` with the environment active:

```powershell
python -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

On first startup, Alembic creates the SQLite database automatically.
Visit:

- http://127.0.0.1:8000/api/v1/health/live — process liveness, version 1.0.0.
- http://127.0.0.1:8000/api/v1/health/ready — database/storage readiness.
- http://127.0.0.1:8000/docs — API reference.

Leave the terminal running. Stop with **Ctrl+C**.

## 9. Start the frontend

Open terminal 2. Ensure it is at the project root. If the prompt ends with `services\backend`, run:

```powershell
cd ../..
```

If it already ends with `evidence-rag-studio`, remain there.

```powershell
npm run dev:web
```

Open **http://localhost:3000**. Use the same hostname consistently so the session cookie is consistent.
Create a local account with a password of at least ten characters. The account is stored on this installation;
it is not a GitHub, OpenAI, or university account.

## 10. Verify the complete workflow

1. Choose **Explore with a sample source**.
2. Wait until the source says **Indexed**.
3. Keep its checkbox selected.
4. Ask: `What limits apply to the West and East regions from March 1?`
5. Leave **Retrieval: Hybrid (RRF)** and **Answer: Local extractive** selected for the first test.
6. Select a citation chip (the amber number) under an answer sentence.
7. The source viewer opens the cited page with the cited words highlighted. Text sources open in
   **Text** view with the quote marked; PDFs and images open in **Page** view.
8. Switch between Page/Text, adjust zoom, navigate pages, or open an evidence crop.
   You can also drag a file onto the library to upload it.
9. Choose **Inspect retrieval** to inspect ranks and passages.
10. Use the moon/sun button in the header; reload to verify the saved theme.
11. Open **Evaluation → Run 40-case check** to queue a background run and produce real fixture measurements. The screen polls progress; you can leave the tab and return.
12. The `⋯` actions menu on each source supports a new version, reindex/retry, original download, and deletion.

A new version or reindex clears saved answers associated with that source so old citation IDs are not
presented as current evidence. Deletion removes all versions and related saved answers.

## 11. Enable scanned PDFs and images

Native PDFs, Markdown, HTML, and text work without Tesseract. Images and scanned PDFs need it.

Install Tesseract using its Windows distribution or WinGet:

```powershell
winget install --id UB-Mannheim.TesseractOCR -e
```

In the repository-root `.env`, set the actual installed path:

```dotenv
ERS_TESSERACT_CMD="C:/Program Files/Tesseract-OCR/tesseract.exe"
ERS_OCR_LANGUAGE=eng
```

Restart the backend. If a source already failed, choose its **Reindex / retry** action.
Tesseract language data must be installed before selecting another OCR language.
On Ubuntu: `sudo apt install tesseract-ocr tesseract-ocr-eng`. On macOS: `brew install tesseract`.

Try the redistributable samples in `evals/fixtures`: a native/rotated PDF, a scanned image, and a scanned PDF.

## 12. Enable actual semantic embeddings and a cross-encoder

The offline default uses deterministic 384-dimensional hashing vectors. It is useful for a reproducible first
run, but it is not a neural embedding model.

Stop the backend. In `services/backend`:

```powershell
uv sync --frozen --extra semantic --python 3.14
```

The extra uses CPU PyTorch on Windows/Linux to avoid downloading the CUDA stack.
It needs additional disk space and Internet access. Model weights are downloaded separately on first use.

Update root `.env`:

```dotenv
ERS_EMBEDDING=sentence-transformers
ERS_RERANKER=cross-encoder
```

Warm the models with the virtual environment's Python:

```powershell
.\.venv\Scripts\python.exe -m app.model_setup
```

Then restart the backend using its venv Python as in step 8.
Reindex every existing source, because stored vectors must match the new embedding model.
Select **Hybrid + rerank** to use the cross-encoder.
Changing configuration alone does not convert previously indexed vectors.
The supplied model revisions are pinned. If you change a model ID, also set its matching
ERS_EMBEDDING_REVISION or ERS_RERANKER_REVISION and reindex when changing embeddings.

If downloads fail, check your network/proxy and access to Hugging Face. Do not disable certificate checks.
The default offline configuration remains usable without these downloads.

## 13. Enable generated answers

Extractive mode quotes source sentences and works without any language model.
The application also provides these configurable adapters:

### Groq or Google Gemini

Follow [the step-by-step Groq/Gemini guide](cloud-providers.md) to create a provider key, set its key/model
pair in the root `.env`, restart the backend, and select it in **Answer**. No local LLM is needed.
The workspace keeps your question and shows a persistent notice if the provider reports a rate limit
or exhausted quota, including a countdown when a retry delay is supplied. You choose when to retry or
switch to local extractive mode. Keys and model names are intentionally blank in `.env.example`.

### Local Ollama

Install Ollama, download a model supported by your machine, and confirm it answers locally.
For example, if you chose the `qwen3:4b` model:

```powershell
ollama pull qwen3:4b
```

Set:

```dotenv
ERS_OLLAMA_URL=http://127.0.0.1:11434
ERS_OLLAMA_MODEL=qwen3:4b
```

Restart the backend and select **Answer: Local Ollama** in the question composer.
CPU generation may be slow. A model name is an example, not a guarantee of hardware suitability or answer quality.

### OpenAI or Anthropic

Set your provider's key and an actual structured-output/tool-capable model available to your account:

```dotenv
ERS_OPENAI_API_KEY=your-own-key
ERS_OPENAI_MODEL=your-available-model
# Or:
ERS_ANTHROPIC_API_KEY=your-own-key
ERS_ANTHROPIC_MODEL=your-available-model
```

Restart the backend; the configured provider appears in the composer.
Only retrieved passages and the question are sent, but those passages can contain private information.
Provider calls can incur charges. No keys are included in the project or exposed to browser JavaScript.

Generated answers must pass local schema and exact quote validation. Invalid citation output is rejected.
Structural validity does not establish semantic support; generated claims are marked **Support not verified**.

### Choosing a retrieval mode

**Retrieval** decides which passages to search for in your selected, indexed sources. **Answer**
decides whether the app quotes sentences locally or sends the question and retrieved passages to a
model. Changing retrieval does not turn on an external API, and changing the answer provider does
not change how the search index is built.

| Option | How it ranks passages | When to try it |
|---|---|---|
| **Lexical** | Matches query words against passage words. SQLite uses BM25-style scoring. | Names, acronyms, distinctive terms, and exact keywords. |
| **Vector** | Compares numeric vectors for the question and each passage. The default vectors come from hashed word counts; the optional local semantic model better handles paraphrases. | Concept searches when the semantic model is enabled; compare with Lexical on the default setup. |
| **Hybrid (RRF)** | Merges lexical and vector rankings, rewarding passages that rank well in either or both. | Start here for most questions. |
| **Hybrid + rerank** | Reorders the hybrid shortlist using query-word overlap by default or the optional local cross-encoder. | Try it when promising passages appear below less relevant ones. More reranking does not guarantee a better answer. |

The backend normally returns up to eight passages. A generic request for a full paper overview may
miss important sections; try asking about the problem, method, and main results as separate questions.
Use **Inspect retrieval** under a completed answer to see the passages and their page numbers.

## 14. Normal daily startup

You do not reinstall dependencies every day.

Terminal 1, from the project root:

```powershell
cd services/backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

Terminal 2, from the root:

```powershell
npm run dev:web
```

Keep both running. Stop both using Ctrl+C before shutting down VS Code.

## 15. Run checks

Backend, from `services/backend`:

```powershell
uv run ruff check .
uv run ruff format --check .
uv run mypy app
uv run pytest
```

Frontend, from the root:

```powershell
npm run lint:web
npm run typecheck:web
npm run test:web
npm run build:web
npm run format:check
```

The checked-in real PostgreSQL RLS test skips unless its two database URLs are configured.
Paid model calls are mocked. OCR tests skip when Tesseract is absent. See docs/validation.md.

## 16. Optional infrastructure profile

Docker is optional. Start with the local profile first. For PostgreSQL/pgvector, Redis, Celery, and a
shared document volume,
install Docker Desktop and follow [docker.md](docker.md). Do not run both profiles on ports 3000/8000 simultaneously.
Their databases and accounts are separate; switching profiles does not migrate local data.

## 17. Common problems

| Symptom | Fix |
|---|---|
| `uv` not recognized | Close all VS Code windows; reopen. Refresh PATH using step 2 if needed. |
| Wrong Python or yellow imports | Select `services/backend/.venv/Scripts/python.exe` again. |
| Activation blocked | Invoke `.venv/Scripts/python.exe` directly, as in step 6. |
| Backend unavailable | Keep terminal 1 running; verify health/ready on port 8000. |
| Address already in use | Stop the old process with Ctrl+C before starting another. |
| Old foundation screen appears | Stop both old servers; open the Issue #2 folder; start both new servers; reload. |
| Source queued after restart | Refresh the document list; pending/expired jobs are recovered for the signed-in owner. |
| Missing OCR | Install Tesseract, set its exact path, restart, and retry the source. |
| Uploaded PDF is marked **Failed** with a `charmap` error | Install the Windows indexing fix, restart the backend, then use the PDF's **⋯ → Reindex / retry** action. The original upload is retained. |
| Embedding mismatch | Keep one configuration and reindex the selected sources. |
| No evidence found | Use a more specific question or add/select an appropriate document. |
| Citation rejected | The model did not provide exact valid evidence. Try extractive mode or another model. |
| CSRF/session error | Reload and sign in again; use localhost consistently. |
| npm version/engine error | Use Node 24 and npm 11. |
| Large or encrypted PDF fails | Use an unencrypted document within the size/page limits. |
| App theme does not change | Use the sun/moon control in the app header, not browser or development-tool preferences. |

Private local files live in root `data/`; do not commit or share that directory.
The project structure and module responsibilities are in [structure.md](structure.md).

## 18. Commit and push to GitHub

If you already have Issue #1 in Git, keep that checkout and its history. Create a real feature branch before
applying the Issue #2 source:

```powershell
git switch -c feat/002-complete-workspace
```

After applying the source and running the checks:

```powershell
git diff --stat
git status --short
python scripts/check_repository_hygiene.py
git add .
git diff --cached --stat
git status --short
git commit -m "feat: complete the private evidence workspace"
git remote -v
git push -u origin feat/002-complete-workspace
```

Check the staged list before committing: .env, .env.docker, data, .venv, models, and node_modules must be absent.
On GitHub, open a PR into main, link the actual Issue #2, and describe the checks and verification limits.
Do not claim the commit history was produced over multiple days if it was not.

If this is your first repository, create an **empty** evidence-rag-studio repository on GitHub without
another README/license. In the extracted project root:

```powershell
git init --initial-branch=main
git config user.name "Your Name"
git config user.email "your-github-email@example.com"
git add .
git diff --cached --stat
git commit -m "feat: add Evidence RAG Studio"
git remote add origin https://github.com/YOUR-USERNAME/evidence-rag-studio.git
git remote -v
git push -u origin main
```

Replace YOUR-USERNAME and verify the URL. Use GitHub's normal sign-in/credential flow.
This creates one honest initial commit for the complete source, rather than reconstructing pretend history.
The archive itself contains no remote, credentials, or Git metadata.



## Updating an existing installation

Follow [upgrade.md](upgrade.md). Keep your existing root `.env` and `data/` folder; do not overwrite
`.env` with `.env.example`. Migration 0002 runs automatically at backend startup in the default profile.
There is no preconfigured testing login. Existing accounts remain in your current database.

The frontend npm scripts start `server.mjs`, which records the actual TCP peer before forwarding private
API requests. Use `npm run dev:web` / the documented npm start command instead of invoking `next` directly.
The host defaults to `127.0.0.1`; `--hostname 0.0.0.0` is available for an explicitly configured deployment.

Optional production-browser checks, from the project root after installing both sets of dependencies:

```powershell
npm run build:web
npx playwright install chromium
npm run test:e2e
```

Tests use separate ports 3011/8011 and a fresh temporary database. They do not use your private collection.
The API-only production-proxy smoke test can run without downloading Chromium:

```powershell
npx playwright test e2e/proxy.spec.ts --project desktop-light
```
