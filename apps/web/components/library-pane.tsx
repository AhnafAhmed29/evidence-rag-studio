"use client";
import { useState, type DragEvent } from "react";
import { fileKind, readableSize, relativeTime } from "../lib/api";
import type { AnswerSummary, Document as SourceDocument } from "../lib/types";
import { Icon } from "./icons";
import { Menu } from "./menu";

const STATE_LABEL: Record<string, string> = {
  ready: "Indexed",
  pending: "Queued",
  processing: "Indexing",
  failed: "Failed",
  superseded: "Superseded",
};

export function LibraryPane({
  open,
  documents,
  loading,
  uploading,
  selectedIds,
  readyCount,
  currentId,
  history,
  activeAnswerId,
  maxUploadMb,
  onToggle,
  onToggleAll,
  onOpen,
  onUpload,
  onChooseFile,
  onNewVersion,
  onRetry,
  onDelete,
  onSample,
  onAnswer,
}: {
  open: boolean;
  documents: SourceDocument[];
  loading: boolean;
  uploading: boolean;
  selectedIds: string[];
  readyCount: number;
  currentId?: string;
  history: AnswerSummary[];
  activeAnswerId?: string;
  maxUploadMb: number;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onOpen: (id: string) => void;
  onUpload: (file: File) => void;
  onChooseFile: () => void;
  onNewVersion: (id: string) => void;
  onRetry: (id: string) => void;
  onDelete: (doc: SourceDocument) => void;
  onSample: () => void;
  onAnswer: (answer: AnswerSummary) => void;
}) {
  const [search, setSearch] = useState("");
  const [dragging, setDragging] = useState(false);
  const visible = documents.filter((doc) =>
    doc.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const processing = documents.some((doc) =>
    ["pending", "processing"].includes(doc.state),
  );

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !uploading) onUpload(file);
  }

  return (
    <aside
      className={`library-pane${open ? " open" : ""}${dragging ? " dragging" : ""}`}
      aria-label="Document collection"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDragging(false);
      }}
      onDrop={drop}
    >
      <div className="library-head">
        <h2>
          Library <span className="count num">{documents.length}</span>
        </h2>
        <button
          type="button"
          className="icon-button bordered"
          aria-label="Upload a document"
          title="Upload a document"
          disabled={uploading}
          onClick={onChooseFile}
        >
          <Icon name="plus" />
        </button>
      </div>

      <label className="search-field">
        <Icon name="search" size={15} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter sources"
          aria-label="Find a source"
        />
      </label>

      <div className="select-all">
        <label>
          <input
            type="checkbox"
            checked={readyCount > 0 && selectedIds.length === readyCount}
            ref={(element) => {
              if (element)
                element.indeterminate =
                  selectedIds.length > 0 && selectedIds.length < readyCount;
            }}
            disabled={!readyCount}
            onChange={onToggleAll}
          />
          Search all ready sources
        </label>
        <span className="num">
          {selectedIds.length}/{readyCount}
        </span>
      </div>

      <div className="document-list">
        {loading ? (
          <div
            className="skeleton-list"
            role="status"
            aria-label="Loading sources"
          >
            <span />
            <span />
            <span />
          </div>
        ) : (
          visible.map((doc) => {
            const busy = ["pending", "processing"].includes(doc.state);
            return (
              <div
                key={doc.id}
                className={
                  currentId === doc.id ? "document-row current" : "document-row"
                }
              >
                <input
                  type="checkbox"
                  aria-label={`Include ${doc.name} in search`}
                  checked={selectedIds.includes(doc.id)}
                  disabled={doc.state !== "ready"}
                  onChange={() => onToggle(doc.id)}
                />
                <button
                  type="button"
                  className="document-open"
                  onClick={() => onOpen(doc.id)}
                  title={`Open ${doc.name}`}
                >
                  <span
                    className={`kind kind-${fileKind(doc.name).toLowerCase()}`}
                  >
                    {fileKind(doc.name)}
                  </span>
                  <span className="document-info">
                    <strong>{doc.name}</strong>
                    <small>
                      <span className={`state-dot ${doc.state}`} />
                      {STATE_LABEL[doc.state] ?? doc.state}
                      {doc.state === "ready" && (
                        <>
                          <span className="sep" />
                          {doc.page_count} page{doc.page_count !== 1 ? "s" : ""}
                          <span className="sep" />
                          {readableSize(doc.size)}
                        </>
                      )}
                      {doc.version > 1 && (
                        <>
                          <span className="sep" />v{doc.version}
                        </>
                      )}
                    </small>
                  </span>
                </button>
                <Menu
                  label={`Actions for ${doc.name}`}
                  trigger={<Icon name="dots" size={16} />}
                  items={[
                    {
                      label: "Upload new version",
                      icon: <Icon name="upload" size={15} />,
                      onSelect: () => onNewVersion(doc.id),
                    },
                    {
                      label: "Reindex / retry",
                      icon: <Icon name="refresh" size={15} />,
                      disabled: busy,
                      onSelect: () => onRetry(doc.id),
                    },
                    {
                      label: "Download original",
                      icon: <Icon name="download" size={15} />,
                      href: `/api/v1/documents/${doc.id}/download`,
                    },
                    {
                      label: "Delete document",
                      icon: <Icon name="trash" size={15} />,
                      danger: true,
                      onSelect: () => onDelete(doc),
                    },
                  ]}
                />
                {busy && <span className="row-progress" aria-hidden="true" />}
                {!!doc.warnings?.length && (
                  <p className="document-error" role="status">
                    <Icon name="alert" size={14} />
                    Some pages could not be read. Open the source for details.
                  </p>
                )}
                {doc.error && (
                  <p className="document-error">
                    <Icon name="alert" size={14} />
                    {doc.error}
                  </p>
                )}
              </div>
            );
          })
        )}
        {!loading && !documents.length && (
          <div className="library-empty">
            <p>No sources yet. Add a file or start with the sample policy.</p>
            <button
              type="button"
              className="button small"
              onClick={onSample}
              disabled={uploading}
            >
              <Icon name="book" size={15} /> Use the sample source
            </button>
          </div>
        )}
        {!loading && !!documents.length && !visible.length && (
          <p className="muted pad">No sources match “{search}”.</p>
        )}
      </div>

      <button
        type="button"
        className="dropzone"
        disabled={uploading}
        onClick={onChooseFile}
      >
        <Icon name="upload" size={18} />
        <span>
          <b>{uploading ? "Uploading…" : "Add a source"}</b>
          <small>
            Drop a file here or browse. PDF, image, Markdown, HTML, or text up
            to {maxUploadMb} MB.
          </small>
        </span>
      </button>

      <section className="history" aria-label="Saved questions">
        <h3>
          Saved questions <span className="count num">{history.length}</span>
        </h3>
        {history.length ? (
          <ul>
            {history.slice(0, 8).map((answer) => (
              <li key={answer.id}>
                <button
                  type="button"
                  className={activeAnswerId === answer.id ? "active" : ""}
                  onClick={() => onAnswer(answer)}
                  title={answer.question}
                >
                  <span>{answer.question}</span>
                  <small>{relativeTime(answer.created_at)}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Questions you ask are saved here.</p>
        )}
      </section>

      <footer className="library-foot">
        <span className={`state-dot ${processing ? "processing" : "ready"}`} />
        {processing
          ? "Indexing sources…"
          : `${readyCount} source${readyCount !== 1 ? "s" : ""} ready`}
      </footer>
    </aside>
  );
}
