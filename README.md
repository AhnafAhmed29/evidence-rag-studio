# Evidence RAG Studio

Evidence RAG Studio is a local research workspace for asking questions about PDFs and other documents. Add your sources, ask a question, and click a citation to see the exact passage in its original context. Use it to check policy limits and exceptions, look up facts in research papers, or find the passage that supports an answer.

The default setup uses local search and quotes directly from your sources. It runs without an API key, a GPU, Docker, or a downloaded language model.

![Research workspace with a document library, a cited answer, and the matching passage highlighted on the PDF page](docs/images/evidence-workspace.png)

*Research workspace in light mode. The selected citation opens page 1 of the bundled sample PDF and highlights the exact source sentence.*

![Research paper open in Evidence RAG Studio with a cited passage highlighted on page 4](docs/images/pdf-citation-example.webp)

*Research paper example. A citation from a local extractive answer opens the matching passage on page 4.*

## Features

| Feature | What you can do |
| --- | --- |
| **Document library** | Add PDFs, PNG/JPEG/WebP images, Markdown, plain text, or HTML. Track indexing, choose which sources to search, upload a new version, and retry indexing. The default upload limit is 20 MB per file. |
| **Source viewer** | Open citations in Page or Text view. Navigate pages, zoom, and inspect an evidence crop when the source has page coordinates. |
| **Retrieval inspection** | Choose one of four search modes and use **Inspect retrieval** to see the ranked passages used for an answer. |
| **Answer modes** | Use **Local extractive** for direct quotes, or configure Gemini, Groq, OpenAI, Anthropic, or a local Ollama model for generated answers. |
| **Provider limit notices** | See an in-app notice when Gemini or Groq reports a usage limit. The composer keeps your question and shows a countdown if the provider gives a retry time. |
| **Workspace and evaluation** | Reopen saved questions, leave feedback, switch between light and dark themes, and compare retrieval modes on a bundled sample collection. |

## Launch in VS Code

### 1. Install the tools and open the project

Install [Node.js 24](https://nodejs.org/en/download) with npm 11 and [uv](https://docs.astral.sh/uv/getting-started/installation/). The backend uses Python 3.14; uv can install and manage it when it sets up the project environment. In Windows PowerShell, an alternative way to install uv is `winget install --id astral-sh.uv -e`. Reopen VS Code after installing it so the terminal sees the updated PATH.

Extract the project if you downloaded a ZIP. In VS Code, use **File → Open Folder** to open `evidence-rag-studio`, the folder containing `package.json` and `.env.example`. Open **Terminal → New Terminal** and check the installed tools:

```text
node --version
npm --version
uv --version
```

Use `npm.cmd --version` if PowerShell blocks `npm.ps1`. For setup details, see the [VS Code guide](docs/development.md).

### 2. Start the backend in terminal 1

Run these commands from the project root. They create `.env` if it is missing and install the locked backend dependencies inside `services/backend/.venv`.

**Windows PowerShell**

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
cd services\backend
uv sync --frozen --python 3.14
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --no-access-log
```

**macOS, Linux, or WSL**

```bash
test -f .env || cp .env.example .env
cd services/backend
uv sync --frozen --python 3.14
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --no-access-log
```

Leave this terminal running. The [readiness endpoint](http://127.0.0.1:8000/api/v1/health/ready) and [API documentation](http://127.0.0.1:8000/docs) are available on port 8000. These commands use the virtual environment's Python directly; activation is optional.

### 3. Start the frontend in terminal 2

Open a second terminal and make sure it is at the **project root**, where `package.json` is. If it opens inside `services/backend`, run `cd ../..` first.

**Windows PowerShell**

```powershell
npm.cmd ci
npm.cmd run dev:web
```

**macOS, Linux, or WSL**

```bash
npm ci
npm run dev:web
```

Leave both terminals running and open **[http://localhost:3000](http://localhost:3000)**.

### 4. Try a question

1. Create a local workspace account. There is no shared test login.
2. Choose **Explore with a sample source** and wait for `sample-policy.md` to show **Indexed**. Keep it selected in the library.
3. Set **Retrieval** to **Hybrid (RRF)** and **Answer** to **Local extractive**. Ask: `What limits apply to the West and East regions from March 1?`
4. Check for the West limit of **8 units** and the East limit of **10 units**. Click a citation to read the source text, then open **Inspect retrieval** to see what was retrieved.

To reproduce the bundled PDF example, upload [`coordinate-policy.pdf`](evals/fixtures/coordinate-policy.pdf), select that source, and ask `What is the West region allocation limit?` PDFs with selectable text work without OCR. For scans and images, see the [Tesseract setup](docs/development.md#11-enable-scanned-pdfs-and-images).

## How search and answers work

When a source is indexed, the backend extracts its text and divides it into searchable passages that retain their source locations. **Retrieval** decides which passages are returned. **Answer** can either quote them directly or ask a model to write using them. The latter is retrieval-augmented generation (RAG).

| Retrieval mode | How it ranks passages |
| --- | --- |
| **Lexical** | Ranks by keyword matches. Useful for exact terms, names, and identifiers. |
| **Vector** | Compares vector representations of the question and passages. The default uses offline word hashing; a semantic embedding model is optional. |
| **Hybrid (RRF)** | Combines the keyword and vector rankings using reciprocal rank fusion. |
| **Hybrid + rerank** | Reorders hybrid candidates with a second scoring pass. The default scores word overlap; an optional model can rerank candidates. |

**Local extractive** returns source sentences verbatim. A generated answer can synthesize several passages, but its coverage is limited to the evidence retrieved for that question. Both answer modes can use the same retrieval settings, so they may cite the same pages. Citation validation checks the source and location; read the linked passage to judge whether it supports the generated claim.

### Optional AI providers

For **Gemini** or **Groq**, set both the key and model in the root `.env` (`ERS_GEMINI_API_KEY` and `ERS_GEMINI_MODEL`, or `ERS_GROQ_API_KEY` and `ERS_GROQ_MODEL`). Use a model available to your account that meets the [provider guide's requirements](docs/cloud-providers.md). Restart the backend and select the provider under **Answer**. The same guide covers access checks and limit notices.

![Answer menu expanded with Google Gemini selected and Local extractive also available](docs/images/gemini-answer-provider.webp)

*Choose **Google Gemini** in the **Answer** menu after configuring the key and model.*

The backend sends your question and retrieved excerpts to the selected cloud provider when you submit a question. Leave cloud providers unconfigured and use **Local extractive** for a trial without API charges. Cloud quotas and billing depend on your provider account. Keep `.env`, API keys, and private documents out of Git.

To use OpenAI or Anthropic, copy the variable names from [`.env.example`](.env.example) and set their values in `.env`. The `ERS_OLLAMA_URL` is the default address of an optional local Ollama server. Ollama is unused unless you configure an Ollama model and select it for answering.

## Retrieval evaluation

Open **Evaluation → Run 40-case check**. The app compares all four retrieval modes on an isolated collection of synthetic documents and questions. The report shows Recall@5, Recall@10, mean reciprocal rank, abstention on unanswerable questions, and retrieval latency. Use **Export JSON** to save a run for comparison. These measurements describe the bundled fixture set and do not measure human judgment of generated answers.

![Dark mode evaluation showing recall, mean reciprocal rank, abstention, and latency for all four retrieval modes](docs/images/retrieval-evaluation.png)

*Evaluation in dark mode. This run used the default hashing vectors and overlap reranker.*

## Project layout

| Path | Contents |
| --- | --- |
| [`apps/web/`](apps/web/) | Next.js 16.4.6, React, and TypeScript interface, including the same-origin API proxy. |
| [`services/backend/`](services/backend/) | FastAPI application for accounts, ingestion, retrieval, generation, and citation validation. SQLite and local file storage are the defaults. |
| [`configs/`](configs/) and [`evals/`](evals/) | Retrieval configuration, evaluation questions, and sample documents. |
| [`e2e/`](e2e/) and [`.github/workflows/`](.github/workflows/) | Browser tests and continuous integration workflows. |
| [`infra/`](infra/) and [`compose.yaml`](compose.yaml) | Optional Docker setup using PostgreSQL with pgvector, Redis, Celery, and a shared local volume. |
| [`docs/`](docs/) and [`scripts/`](scripts/) | Operating guides and development utilities. |

Read the [architecture](docs/architecture.md) and [detailed project structure](docs/structure.md) for the source flow. Use the [upgrade guide](docs/upgrade.md) to preserve an existing installation's accounts, documents, and configuration. See the [Docker guide](docs/docker.md) and [operating limits](docs/limitations.md) before changing the default localhost setup.

## Development and license

Run frontend tests with `npm run test:web` from the root and backend tests with `uv run --frozen pytest` from `services/backend`. See [validation](docs/validation.md) for the full checks, [CONTRIBUTING.md](CONTRIBUTING.md) for development guidance, and [SECURITY.md](SECURITY.md) for reporting issues.

The project source and original fixtures are licensed under the [Apache License 2.0](LICENSE). Third-party components retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
