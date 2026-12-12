# Groq and Gemini in VS Code

Groq and Google Gemini are optional cloud answer providers. You can enable either or both.
No Ollama installation, local LLM, GPU, extra Python package, or database migration is needed for this feature.
Local extractive mode remains available without a key.

For a zero-API-cost trial, keep all cloud keys and model settings blank and use **Local extractive**.
You can upload, index, search, ask, and inspect citations without signing up for cloud billing. If you
enable a cloud provider, verify that your specific project and model are eligible for its free tier
and keep paid billing disabled. The app cannot enforce a cloud provider's billing plan.

## 1. Keep your existing installation

Follow [upgrade.md](upgrade.md) if you are replacing an older project folder. Preserve your root `.env`
and private `data/` directory. For a first installation, follow [development.md](development.md).
Keep Python 3.14 and Node 24. Open the whole `evidence-rag-studio` folder in VS Code.

## 2. Create your own provider keys

- **Groq:** open the [Groq console](https://console.groq.com/keys), create a key, and check the models
  available to your account. This adapter requires a model supporting **strict JSON schema**.
  `openai/gpt-oss-20b` is an example listed in the official structured-output documentation.
- **Gemini:** open [Google AI Studio](https://aistudio.google.com/api-keys), create a Gemini API key in
  your project, and select a text model supporting structured output. `gemini-3.8-flash` is a current
  model-name example; use a model your project can access.

Model access, free-tier eligibility, pricing, and quotas depend on the provider/account and can
change. The application does not enable billing or promise unlimited free requests. Check the
provider console before use.

## 3. Edit the root configuration

In VS Code, open the `.env` beside `package.json`, not inside `services/backend` or `apps/web`.
Add the pairs you want to use, replacing the key placeholders with your own keys:

```dotenv
# Optional Groq
ERS_GROQ_API_KEY=replace-with-your-groq-key
ERS_GROQ_MODEL=openai/gpt-oss-20b

# Optional Google Gemini
ERS_GEMINI_API_KEY=replace-with-your-gemini-key
ERS_GEMINI_MODEL=gemini-3.8-flash
```

Both the key and model must be nonempty for a provider to appear in the interface. Leave both blank
for an unused provider. Do not copy `.env.example` over an existing `.env`.
Keep keys in this server configuration: do not add a `NEXT_PUBLIC_` prefix, put them in frontend source,
commit `.env`, or paste them into the question box. No keys are shipped with the project.

## 4. Restart the backend and open the frontend

Stop the backend with **Ctrl+C**. In terminal 1, from the project root on Windows PowerShell:

```powershell
cd services/backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
```

If the terminal is already inside `services/backend`, skip the `cd` command.
Using the venv executable directly works even if PowerShell blocks activation.
On Linux/macOS, the equivalent executable is `.venv/bin/python`.

In terminal 2, from the project root:

```powershell
npm run dev:web
```

If the frontend is already running, keep it running and refresh the page after the backend restarts.
Open [http://localhost:3000](http://localhost:3000) and sign in using your existing local account.

## 5. Select a provider and ask

1. Upload a source, or use the sample source. Wait until it says **Indexed** and keep it selected.
2. In the question composer, open the **Answer** selector.
3. Choose **Groq** or **Google Gemini**.
4. Enter a question and click **Ask**. Each click sends the question and retrieved passages to that
   provider. A key being configured does not send documents automatically.
5. Select a citation to inspect the original passage. Generated answers still undergo local schema,
   owner, exact-quote, and source-version checks. Claims remain **Support not verified** for semantic
   correctness. Invalid citations reject the whole answer and are not saved.

Gemini selects numbered excerpts supplied by the backend. The backend attaches the original text
and coordinates, so PDF line wraps, punctuation, and repeated text do not need to be retyped by the
model. A summary covers the retrieved evidence. For a particular section, name it in the question.

These integrations affect answer generation. They do not replace the configured retrieval embeddings
or reranker, and they do not turn OCR text into native vision reasoning.

## 6. When an API limit is reached

An actual provider limit response shows a persistent **Groq API limit reached** or
**Google Gemini API limit reached** notification in the workspace. This is an in-app notification;
no operating-system notification permission is needed.

- The question stays in the composer and no failed answer is added to history.
- A supplied `Retry-After` or Gemini `RetryInfo` delay becomes a countdown. **Ask** is disabled for
  that provider until the countdown finishes. Dismissing the notice does not bypass the delay.
- If there is no usable delay, the notice explicitly says that no reset time was supplied. Check
  the provider's quota/account page. The app does not invent a daily reset time or permanent lockout.
- **Use local extractive** changes the selector only. Click **Ask** yourself to retry locally.
  You can also select another configured provider. Switching or waiting never submits automatically.
- **Check provider limits** opens the relevant official limits documentation. **Dismiss** hides the
  notice. A successful later answer with that provider clears its recorded limit.

The countdown is advisory: another request/token/daily limit may still apply afterward. Quota/credit
exhaustion is distinguished only when the provider supplies a recognizable code or quota identifier;
an ordinary HTTP 429 remains a general usage-limit notice. Invalid keys/model access and provider
outages show separate errors. A provider authentication error does not sign you out of this app.

This is reactive handling of failed requests, not an account billing dashboard. It cannot detect quota
used by other applications in advance, estimate remaining credits reliably, or guarantee the next
request will succeed. Notices and cooldowns are kept for the current mounted workspace session.
Refreshing clears that local display state; the provider continues enforcing its own limits.

## Troubleshooting

### Check the Gemini key and model

1. Open [API Keys in Google AI Studio](https://aistudio.google.com/api-keys) and confirm that the
   key belongs to the project you intend to use. If an older standard key is marked **Unrestricted**,
   restrict it to the Gemini API in AI Studio. If the key is blocked or rejected, create a new key
   in the same eligible project and update `ERS_GEMINI_API_KEY` in the root `.env`.
2. Check that project in [AI Studio](https://aistudio.google.com/projects). Complete any free-tier
   verification Google requests, keep paid billing off, and set `ERS_GEMINI_MODEL` to the exact
   ID of an available text model that supports structured output. A new key does not change a
   project's eligibility or quota.
3. From `services/backend` in PowerShell, with the virtual environment already installed, run:

```powershell
.\.venv\Scripts\python.exe -m app.generation.gemini
```

This reads the same settings as the backend and fetches model metadata. A pass means the key was
accepted for that lookup and the model lists `generateContent`. If that passes and your project is
on the free tier, test actual generation:

```powershell
.\.venv\Scripts\python.exe -m app.generation.gemini --generate
```

This sends one synthetic question with a sample sentence using the same structured answer and
numbered excerpt format as the app. It verifies that a sample reference resolves. It counts toward
generation quota and a paid project can charge for it. Neither check prints the key or uses your
files. If both pass, restart the backend from the same terminal, refresh the browser, and try a
focused question on an indexed source.

If an old key or model seems to stick, check for overrides. A value set in the terminal's
environment takes precedence over both files, and a legacy `services/backend/.env` takes
precedence over the root `.env`. From `services/backend` these commands report only whether the
overrides exist, without showing values:

```powershell
Test-Path Env:ERS_GEMINI_API_KEY
Test-Path Env:ERS_GEMINI_MODEL
Test-Path .env
```

Remove or correct only the stale Gemini settings, then rerun the check and restart the backend.

Gemini requests on Windows now use the operating system's trusted certificate store by default. If
you set `SSL_CERT_FILE` or `SSL_CERT_DIR` in the backend process, HTTPX uses that configuration instead.
Keep certificate and hostname verification enabled. If a network proxy still causes a certificate
error, check its settings and the approved CA certificate for your network.

Gemini uses a default generation cap of 4096 tokens. You can set
`ERS_GEMINI_MAX_OUTPUT_TOKENS` in the root `.env` (256–8192), then restart the backend. The budget may
include thinking tokens. For `gemini-3.8-flash` and `gemini-3.6-flash` the app requests low thinking
to limit time and token use for cited answers. This is a per-request cap, not a billing or quota limit.

### Interpret the message

| Symptom | Action |
|---|---|
| Provider missing from Answer selector | Set both its key and model, save the root `.env`, restart backend, refresh page. |
| API key rejected | Check the key in the root `.env` and its restrictions in Google AI Studio. Keep using your local app account. |
| API key restricted | Check that the key allows the Generative Language API and permits requests from the backend. A browser referrer restriction is for browser requests. |
| Generative Language API disabled | Enable that API in the Google Cloud project that owns the key, if you have permission. |
| HTTP 403 or project access rejected | Check the key's project and any verification or model access notices in AI Studio. If metadata works and generation returns 403, ask the project owner or Google to check generation access. If the 403 is not a recognized Google error, also check any network proxy. |
| Model unavailable | Verify the exact model ID and that it supports `generateContent` and structured output for your project. |
| HTTPS certificate or connection failed | Check the backend machine's proxy, firewall, and trusted certificates. Run the metadata check above. |
| Timed out or stopped early | Ask about one section of one source. Try a faster available model for a timeout or raise the token cap for a truncated response if your quota allows. |
| Prompt or response blocked | Ask a focused question or use Local extractive. The app does not change Google's safety settings. |
| Provider rejected this request | Check the exact model identifier and structured-output support. Groq requires strict JSON schema support. |
| API usage limit reached | Respect the supplied delay, check the provider console, or select local extractive/another configured provider. |
| Quota or credits exhausted | Check your plan, billing, project quotas, and reset schedule in the provider console. There may be no retry delay. |
| Invalid structured output / citation validation failed | Try a more specific question, a supported model, or local extractive mode. No invalid answer is saved. |
| Gemini upstream HTTP 503 | Wait briefly and retry once. If it persists, try a different model available on the same project, or use Local extractive. |
| Gemini upstream HTTP 500 or 502 | Try the synthetic generation check. If it still fails, try a different model for 500, or check Gemini status and any network proxy for 502. |
| Other provider failure | Check backend connectivity and provider status, then retry manually. No automatic billable retry runs. |

If Gemini generation is unavailable on your free project, select **Local extractive** to keep
using the indexed sources without paying for an API.

For Compose installations, the root `.env` values are passed only to the API service. After following
the existing [upgrade instructions](upgrade.md#existing-compose-installations), recreate the API:

```powershell
docker compose --env-file .env --env-file .env.docker up -d --force-recreate api
```

Do not put these keys in `.env.docker` unless that is your deliberate deployment configuration.
When both env files define the same value, the later file takes precedence.

## Official references

- [Groq structured outputs and supported models](https://console.groq.com/docs/structured-outputs)
- [Groq rate limits](https://console.groq.com/docs/rate-limits)
- [Gemini models](https://ai.google.dev/gemini-api/docs/models)
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- [Gemini generateContent REST reference](https://ai.google.dev/api/generate-content)
- [Gemini model metadata](https://ai.google.dev/api/models)
- [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Gemini troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting)

Contract, citation, error, proxy, and UI tests use mocked provider responses. No live Groq/Gemini key
was used for the handoff; this is not evidence of model quality or of your account's quota eligibility.
