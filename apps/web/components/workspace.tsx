"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  api,
  ApiError,
  errorMessage,
  MODE_NAMES,
  PROVIDER_NAMES,
  relativeTime,
  UNAUTHORIZED_EVENT,
} from "../lib/api";
import type {
  Answer,
  AnswerSummary,
  Capabilities,
  Citation,
  Document as SourceDocument,
  DocumentDetail,
  Evaluation,
  User,
} from "../lib/types";
import { useProviderLimits } from "../lib/use-provider-limits";
import { ProviderLimitNotice } from "./provider-limit-notice";
import { useDrawerFocus } from "../lib/use-drawer-focus";
import { AnswerView } from "./answer-view";
import { AuthScreen, Brand, EvidenceSpecimen } from "./auth-screen";
import { EvaluationPanel } from "./evaluation-panel";
import { EvidenceViewer } from "./evidence-viewer";
import { Icon } from "./icons";
import { LibraryPane } from "./library-pane";
import { Menu } from "./menu";
import { ThemeControl } from "./theme-control";

const SAMPLE_QUESTION =
  "What limits apply to the West and East regions from March 1?";

export function Workspace() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [connectionError, setConnectionError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    api<User>("/auth/me")
      .then((result) => {
        if (mounted) {
          setUser(result);
          setConnectionError("");
        }
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        if (error instanceof ApiError && error.status === 401) {
          setUser(null);
          setConnectionError("");
        } else
          setConnectionError(
            errorMessage(error, "Cannot connect to the backend."),
          );
      });
    return () => {
      mounted = false;
    };
  }, [attempt]);
  useEffect(() => {
    const expired = () => {
      setAuthNotice("Your session expired. Sign in again to continue.");
      setUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, expired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, expired);
  }, []);

  if (connectionError)
    return (
      <div className="center-screen">
        <Brand />
        <div className="center-card">
          <span className="center-icon">
            <Icon name="alert" size={22} />
          </span>
          <h1>The workspace is offline.</h1>
          <p role="alert">{connectionError}</p>
          <p className="muted">
            Start the Python backend on port 8000, then retry.
          </p>
          <button
            type="button"
            className="button primary"
            onClick={() => setAttempt(attempt + 1)}
          >
            <Icon name="refresh" size={16} />
            Retry connection
          </button>
        </div>
      </div>
    );
  if (user === undefined)
    return (
      <div className="center-screen" role="status">
        <Brand />
        <p className="muted">Opening your workspace…</p>
      </div>
    );
  if (!user)
    return (
      <AuthScreen
        key={authNotice}
        notice={authNotice}
        onSignIn={(next) => {
          setAuthNotice("");
          setUser(next);
        }}
      />
    );
  return (
    <ResearchWorkspace
      key={user.id}
      user={user}
      onSignOut={() => setUser(null)}
    />
  );
}

function ResearchWorkspace({
  user,
  onSignOut,
}: {
  user: User;
  onSignOut: () => void;
}) {
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [history, setHistory] = useState<AnswerSummary[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [activeAnswer, setActiveAnswer] = useState<Answer | null>(null);
  const [tab, setTab] = useState<"research" | "evaluation">("research");
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState("hybrid");
  const [provider, setProvider] = useState("extractive");
  const providerLimits = useProviderLimits(provider);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState<DocumentDetail | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [page, setPage] = useState(1);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SourceDocument | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const answerRequest = useRef(0);
  const sourceRequest = useRef(0);
  const closePanel = useCallback((panel: "library" | "source") => {
    if (panel === "library") setLibraryOpen(false);
    else {
      sourceRequest.current++;
      setSource(null);
      setCitation(null);
    }
  }, []);
  useDrawerFocus(
    shell,
    libraryOpen,
    !!source && tab === "research",
    closePanel,
  );
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const questionInput = useRef<HTMLTextAreaElement>(null);
  const ready = documents.filter((doc) => doc.state === "ready");
  const selectedIds =
    selected === null
      ? ready.map((doc) => doc.id)
      : selected.filter((id) => ready.some((doc) => doc.id === id));
  const processing = documents.some((doc) =>
    ["pending", "processing"].includes(doc.state),
  );

  const recordEvaluation = useCallback((run: Evaluation) => {
    setEvaluations((previous) =>
      [run, ...previous.filter((item) => item.id !== run.id)]
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, 10),
    );
  }, []);
  const refreshDocuments = useCallback(async () => {
    const result = await api<SourceDocument[]>("/documents");
    setDocuments(result);
    return result;
  }, []);
  useEffect(() => {
    let mounted = true;
    Promise.all([
      api<SourceDocument[]>("/documents"),
      api<AnswerSummary[]>("/answers"),
      api<Capabilities>("/capabilities"),
      api<Evaluation[]>("/evaluations"),
    ])
      .then(([docs, answers, caps, runs]) => {
        if (mounted) {
          setDocuments(docs);
          setHistory(answers);
          setCapabilities(caps);
          setEvaluations(runs);
        }
      })
      .catch((error: unknown) => {
        if (mounted)
          setError(errorMessage(error, "Could not load the workspace."));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => {
      void refreshDocuments().catch((error: unknown) =>
        setError(errorMessage(error, "Document polling failed.")),
      );
    }, 1800);
    return () => clearInterval(timer);
  }, [processing, refreshDocuments]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (settingsOpen) settingsDialog.current?.showModal();
    else settingsDialog.current?.close();
  }, [settingsOpen]);
  useEffect(() => {
    if (deleteTarget) deleteDialog.current?.showModal();
    else deleteDialog.current?.close();
  }, [deleteTarget]);

  function toggleDocument(id: string) {
    setSelected((previous) => {
      const current = previous ?? ready.map((doc) => doc.id);
      return current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];
    });
  }
  function chooseFile(versionOf: string | null = null) {
    setRevisionTarget(versionOf);
    input.current?.click();
  }
  async function upload(file: File, versionOf?: string | null) {
    setUploading(true);
    setError("");
    setNotice("");
    const form = new FormData();
    form.append("file", file);
    if (versionOf) form.append("document_id", versionOf);
    try {
      const result = await api<SourceDocument & { duplicate: boolean }>(
        "/documents",
        { method: "POST", body: form },
      );
      await refreshDocuments();
      setSelected((previous) =>
        previous === null
          ? null
          : Array.from(new Set([...previous, result.id])),
      );
      setNotice(
        result.duplicate
          ? "This file is already in your library."
          : `${result.name} was uploaded and is being indexed.`,
      );
      if (versionOf) {
        setSource(null);
        setCitation(null);
        setActiveAnswer(null);
        setHistory(await api<AnswerSummary[]>("/answers"));
      }
    } catch (error) {
      setError(errorMessage(error, "The upload failed."));
    } finally {
      setUploading(false);
      setRevisionTarget(null);
      if (input.current) input.current.value = "";
    }
  }
  async function sample() {
    try {
      const response = await fetch("/sample-policy.md");
      if (!response.ok) throw new Error("The sample file could not be loaded.");
      await upload(
        new File([await response.blob()], "sample-policy.md", {
          type: "text/markdown",
        }),
      );
      setQuestion(SAMPLE_QUESTION);
    } catch (error) {
      setError(errorMessage(error, "Could not load the sample."));
    }
  }
  async function inspect(documentId: string, reference?: Citation) {
    const request = ++sourceRequest.current;
    setError("");
    try {
      const verified = reference
        ? await api<Citation>(`/citations/${reference.id}`)
        : null;
      const doc = await api<DocumentDetail>(`/documents/${documentId}`);
      if (request !== sourceRequest.current) return;
      setSource(doc);
      setCitation(verified);
      setPage(verified?.page ?? 1);
      setLibraryOpen(false);
    } catch (error) {
      if (request === sourceRequest.current)
        setError(errorMessage(error, "Could not open the source."));
    }
  }
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      !question.trim() ||
      !selectedIds.length ||
      providerLimits.blocked
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const answer = await api<Answer>("/answers", {
        method: "POST",
        body: JSON.stringify({
          question: question.trim(),
          document_ids: selectedIds,
          mode,
          provider,
        }),
      });
      providerLimits.recovered(provider);
      setActiveAnswer(answer);
      setCitation(null);
      setHistory((previous) => [answer, ...previous].slice(0, 30));
      setQuestion("");
    } catch (error) {
      if (!providerLimits.capture(error))
        setError(errorMessage(error, "The question could not be answered."));
    } finally {
      setBusy(false);
    }
  }

  async function openAnswer(id: string) {
    const request = ++answerRequest.current;
    setError("");
    try {
      const answer = await api<Answer>(`/answers/${id}`);
      if (request !== answerRequest.current) return;
      setActiveAnswer(answer);
      setTab("research");
      setCitation(null);
      setSource(null);
      setLibraryOpen(false);
    } catch (error) {
      if (request === answerRequest.current)
        setError(
          errorMessage(error, "This saved question is no longer available."),
        );
    }
  }
  async function retry(id: string) {
    setError("");
    try {
      await api(`/documents/${id}/retry`, { method: "POST" });
      await refreshDocuments();
      setActiveAnswer(null);
      setSource(null);
      setHistory(await api<AnswerSummary[]>("/answers"));
      setNotice(
        "Reindexing started. Saved answers for this source were cleared.",
      );
    } catch (error) {
      setError(errorMessage(error, "Retry failed."));
    }
  }
  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/documents/${deleteTarget.id}`, { method: "DELETE" });
      await refreshDocuments();
      if (source?.id === deleteTarget.id) {
        setSource(null);
        setCitation(null);
      }
      setActiveAnswer(null);
      setHistory(await api<AnswerSummary[]>("/answers"));
      setNotice(`${deleteTarget.name} and its related answers were deleted.`);
      setDeleteTarget(null);
    } catch (error) {
      setError(errorMessage(error, "Deletion failed."));
    } finally {
      setDeleting(false);
    }
  }
  async function signOut() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* The server session may already be gone; leave the workspace either way. */
    }
    onSignOut();
  }
  function newQuestion() {
    setTab("research");
    setActiveAnswer(null);
    setCitation(null);
    setQuestion("");
    questionInput.current?.focus();
  }

  const embeddingLabel = !capabilities
    ? ""
    : capabilities.embedding === "hashing-v1-384"
      ? " with offline hashing vectors"
      : " with semantic embeddings";
  const sourceCount = `${selectedIds.length} source${selectedIds.length !== 1 ? "s" : ""}`;

  return (
    <div
      ref={shell}
      className={[
        "studio",
        tab === "evaluation" ? "is-evaluation" : "",
        source ? "has-source" : "",
        libraryOpen ? "library-open" : "",
      ].join(" ")}
    >
      <header className="topbar">
        <button
          type="button"
          className="icon-button library-toggle"
          aria-label={libraryOpen ? "Hide library" : "Show library"}
          aria-expanded={libraryOpen}
          onClick={() => setLibraryOpen(!libraryOpen)}
        >
          <Icon name="sidebar" />
        </button>
        <Brand />
        <nav className="tabs" aria-label="Workspace sections">
          <button
            type="button"
            className={tab === "research" ? "active" : ""}
            aria-current={tab === "research" ? "page" : undefined}
            onClick={() => setTab("research")}
          >
            <Icon name="book" size={16} /> Research
          </button>
          <button
            type="button"
            className={tab === "evaluation" ? "active" : ""}
            aria-current={tab === "evaluation" ? "page" : undefined}
            onClick={() => setTab("evaluation")}
          >
            <Icon name="chart" size={16} /> Evaluation
          </button>
        </nav>
        <div className="topbar-actions">
          <span
            className="env-chip"
            title="Accounts, files, and answers stay on this installation"
          >
            <Icon name="lock" size={14} />
            Private workspace
          </span>
          <ThemeControl />
          <button
            type="button"
            className="icon-button"
            aria-label="Workspace settings"
            title="Workspace settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Icon name="settings" />
          </button>
          <Menu
            label="Account"
            className="avatar-button"
            trigger={
              <span className="avatar" aria-hidden="true">
                {user.name.charAt(0).toUpperCase()}
              </span>
            }
            header={
              <>
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </>
            }
            items={[
              {
                label: "Sign out",
                icon: <Icon name="logout" size={15} />,
                onSelect: () => void signOut(),
              },
            ]}
          />
        </div>
      </header>

      <div className="studio-body">
        <LibraryPane
          open={libraryOpen}
          documents={documents}
          loading={loading}
          uploading={uploading}
          selectedIds={selectedIds}
          readyCount={ready.length}
          currentId={source?.id}
          history={history}
          activeAnswerId={activeAnswer?.id}
          maxUploadMb={capabilities?.max_upload_mb ?? 20}
          onToggle={toggleDocument}
          onToggleAll={() =>
            setSelected(
              selectedIds.length === ready.length ? [] : ready.map((d) => d.id),
            )
          }
          onOpen={(id) => void inspect(id)}
          onUpload={(file) => void upload(file)}
          onChooseFile={() => chooseFile()}
          onNewVersion={(id) => chooseFile(id)}
          onRetry={(id) => void retry(id)}
          onDelete={setDeleteTarget}
          onSample={() => void sample()}
          onAnswer={(answer) => void openAnswer(answer.id)}
        />
        <button
          type="button"
          className="scrim"
          aria-label="Close panel"
          tabIndex={-1}
          onClick={() => closePanel(libraryOpen ? "library" : "source")}
        />
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.txt,.html,.htm"
          aria-label="Document upload"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file, revisionTarget);
          }}
        />

        <main className="work-area">
          {(error || notice || providerLimits.notice) && (
            <div className="toasts">
              {providerLimits.notice && (
                <ProviderLimitNotice
                  notice={providerLimits.notice}
                  remainingSeconds={providerLimits.remainingSeconds}
                  onDismiss={providerLimits.dismiss}
                  onLocal={() => setProvider("extractive")}
                />
              )}
              {error && (
                <div className="alert error" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{error}</span>
                  <button
                    type="button"
                    className="icon-button small"
                    aria-label="Dismiss error"
                    onClick={() => setError("")}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}
              {notice && (
                <div className="alert success" role="status">
                  <Icon name="check" size={16} />
                  <span>{notice}</span>
                  <button
                    type="button"
                    className="icon-button small"
                    aria-label="Dismiss notification"
                    onClick={() => setNotice("")}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "evaluation" ? (
            <div className="work-scroll">
              <EvaluationPanel runs={evaluations} onRun={recordEvaluation} />
            </div>
          ) : (
            <>
              <div className="work-scroll" aria-live="polite">
                {busy ? (
                  <div className="answer thinking" role="status">
                    <h1>{question.trim()}</h1>
                    <p className="muted">
                      Searching {sourceCount} and checking citation locations…
                    </p>
                    <div className="skeleton-lines" aria-hidden="true">
                      <span />
                      <span />
                      <span className="short" />
                    </div>
                  </div>
                ) : activeAnswer ? (
                  <>
                    <div className="work-bar">
                      <span className="muted">
                        Asked {relativeTime(activeAnswer.created_at)}
                      </span>
                      <button
                        type="button"
                        className="button ghost small"
                        onClick={newQuestion}
                      >
                        <Icon name="plus" size={15} /> New question
                      </button>
                    </div>
                    <AnswerView
                      key={activeAnswer.id}
                      answer={activeAnswer}
                      activeCitation={citation?.id}
                      onCitation={(reference) =>
                        void inspect(reference.document_id, reference)
                      }
                    />
                  </>
                ) : (
                  <Welcome
                    hasDocuments={!!documents.length}
                    hasSample={ready.some(
                      (doc) => doc.name === "sample-policy.md",
                    )}
                    readyCount={ready.length}
                    uploading={uploading}
                    history={history}
                    onSample={() => void sample()}
                    onUpload={() => chooseFile()}
                    onAsk={(text) => {
                      setQuestion(text);
                      questionInput.current?.focus();
                    }}
                  />
                )}
              </div>

              <div className="composer-dock">
                <form className="composer" onSubmit={ask}>
                  <label className="sr-only" htmlFor="question">
                    Ask your sources a question
                  </label>
                  <textarea
                    id="question"
                    ref={questionInput}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={
                      selectedIds.length
                        ? `Ask a question about ${sourceCount}…`
                        : "Add or select an indexed source to ask a question"
                    }
                    maxLength={2000}
                    rows={2}
                    disabled={busy}
                    required
                    minLength={3}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                        e.currentTarget.form?.requestSubmit();
                    }}
                  />
                  <div className="composer-bar">
                    <label className="select-field">
                      <span>Retrieval</span>
                      <select
                        value={mode}
                        onChange={(e) => setMode(e.target.value)}
                        disabled={busy}
                        aria-label="Retrieval mode"
                      >
                        {Object.entries(MODE_NAMES).map(([key, name]) => (
                          <option key={key} value={key}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="select-field">
                      <span>Answer</span>
                      <select
                        value={provider}
                        onChange={(e) => setProvider(e.target.value)}
                        disabled={busy}
                        aria-label="Answer provider"
                      >
                        {(capabilities?.providers ?? ["extractive"]).map(
                          (name) => (
                            <option key={name} value={name}>
                              {PROVIDER_NAMES[name] ?? name}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <span className="composer-hint">
                      <kbd>Ctrl</kbd>
                      <kbd>Enter</kbd>
                    </span>
                    <button
                      className="button primary ask"
                      type="submit"
                      disabled={
                        busy ||
                        providerLimits.blocked ||
                        !selectedIds.length ||
                        question.trim().length < 3
                      }
                      aria-label="Ask question"
                    >
                      {busy
                        ? "Reading…"
                        : providerLimits.blocked
                          ? "Wait…"
                          : "Ask"}
                      <Icon name="arrow" size={16} />
                    </button>
                  </div>
                </form>
                <p className="composer-caption">
                  Searching {sourceCount}
                  {embeddingLabel}.
                  {provider !== "extractive" &&
                    provider !== "ollama" &&
                    " Retrieved excerpts will be sent to the selected provider."}
                </p>
              </div>
            </>
          )}
        </main>

        {tab === "research" && (
          <EvidenceViewer
            key={source?.version_id ?? "empty"}
            document={source}
            citation={citation}
            page={page}
            onPage={setPage}
            onClose={() => {
              sourceRequest.current++;
              setSource(null);
              setCitation(null);
            }}
          />
        )}
      </div>

      <dialog
        ref={settingsDialog}
        className="dialog"
        aria-labelledby="settings-title"
        onCancel={() => setSettingsOpen(false)}
        onClose={() => setSettingsOpen(false)}
      >
        <header className="dialog-head">
          <h2 id="settings-title">Workspace settings</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close settings"
            onClick={() => setSettingsOpen(false)}
          >
            <Icon name="close" />
          </button>
        </header>
        <p className="muted">Signed in as {user.email}</p>
        <dl className="facts">
          <div>
            <dt>Application</dt>
            <dd>Evidence RAG Studio {capabilities?.version}</dd>
          </div>
          <div>
            <dt>Answer providers</dt>
            <dd>
              {capabilities?.providers
                .map((name) => PROVIDER_NAMES[name] ?? name)
                .join(", ")}
            </dd>
          </div>
          <div>
            <dt>Embedding model</dt>
            <dd>{capabilities?.embedding}</dd>
          </div>
          <div>
            <dt>Reranker</dt>
            <dd>{capabilities?.reranker}</dd>
          </div>
          <div>
            <dt>Storage / worker</dt>
            <dd>
              {capabilities?.storage} / {capabilities?.queue}
            </dd>
          </div>
          <div>
            <dt>Source limits</dt>
            <dd>
              {capabilities?.max_upload_mb} MB, {capabilities?.max_pages} pages
            </dd>
          </div>
        </dl>
        <div className="note">
          <p>
            Hashing vectors match token patterns; they are not semantic
            embeddings. The overlap reranker scores query-term coverage.
            Semantic models and answer providers are configured in the project’s
            <code>.env</code> file.
          </p>
          <p>
            Extractive mode makes no model calls. With OpenAI or Anthropic
            selected, retrieved excerpts are sent to that provider, and
            generated sentences are not independently checked for support.
          </p>
        </div>
      </dialog>

      <dialog
        ref={deleteDialog}
        className="dialog narrow"
        aria-labelledby="delete-title"
        onCancel={() => setDeleteTarget(null)}
        onClose={() => setDeleteTarget(null)}
      >
        <span className="center-icon danger">
          <Icon name="trash" size={20} />
        </span>
        <h2 id="delete-title">Delete {deleteTarget?.name}?</h2>
        <p className="muted">
          All versions, extracted text, vectors, citations, and saved answers
          that use this source are removed. This can’t be undone.
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            className="button"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
            Keep document
          </button>
          <button
            type="button"
            className="button danger"
            disabled={deleting}
            onClick={() => void remove()}
          >
            {deleting ? "Deleting…" : "Delete document"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

function Welcome({
  hasDocuments,
  hasSample,
  readyCount,
  uploading,
  history,
  onSample,
  onUpload,
  onAsk,
}: {
  hasDocuments: boolean;
  hasSample: boolean;
  readyCount: number;
  uploading: boolean;
  history: AnswerSummary[];
  onSample: () => void;
  onUpload: () => void;
  onAsk: (question: string) => void;
}) {
  if (!hasDocuments)
    return (
      <section className="welcome">
        <h1>Ask your documents, then check the answer.</h1>
        <p className="lede">
          Add a source to your library. Each sentence in an answer links to the
          page and the exact words it came from, so you can check it in the
          source viewer.
        </p>
        <div className="welcome-actions">
          <button
            type="button"
            className="button primary large"
            disabled={uploading}
            onClick={onSample}
          >
            <Icon name="book" size={17} /> Explore with a sample source
          </button>
          <button
            type="button"
            className="button large"
            disabled={uploading}
            onClick={onUpload}
          >
            <Icon name="upload" size={17} /> Upload a document
          </button>
        </div>
        <EvidenceSpecimen />
        <ol className="steps">
          <li>
            <b>Add sources.</b> PDFs, scans, images, Markdown, HTML, or text.
            Scans are read with OCR.
          </li>
          <li>
            <b>Ask a question.</b> Choose which sources to search and how
            passages are ranked.
          </li>
          <li>
            <b>Check the evidence.</b> Open any citation to see the highlighted
            words on the original page.
          </li>
        </ol>
      </section>
    );
  return (
    <section className="welcome compact">
      <h1>What do you want to find out?</h1>
      <p className="lede">
        {readyCount
          ? `${readyCount} indexed source${readyCount !== 1 ? "s are" : " is"} ready. Type a question below, or reuse one you asked before.`
          : "Your sources are still indexing. You can ask once at least one is ready."}
      </p>
      {!!history.length && (
        <div className="recent">
          <h2>Recent questions</h2>
          <ul>
            {history.slice(0, 4).map((answer) => (
              <li key={answer.id}>
                <button type="button" onClick={() => onAsk(answer.question)}>
                  <Icon name="search" size={15} />
                  <span>{answer.question}</span>
                  <small>{relativeTime(answer.created_at)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!history.length && hasSample && (
        <button
          type="button"
          className="suggestion"
          onClick={() => onAsk(SAMPLE_QUESTION)}
        >
          <Icon name="search" size={15} />
          {SAMPLE_QUESTION}
        </button>
      )}
    </section>
  );
}
