"use client";
import { useEffect, useRef, useState } from "react";
import type { Citation, DocumentDetail } from "../lib/types";
import { Icon } from "./icons";

function highlightedText(text: string, citation: Citation | null) {
  const quote = citation?.quote;
  let start = citation?.page_start ?? -1;
  if (!quote) return { before: text, quote: "", after: "" };
  if (start < 0 || text.slice(start, citation?.page_end) !== quote) {
    start = text.indexOf(quote);
    // Legacy records lack page offsets. Do not highlight an arbitrary repeated occurrence.
    if (start >= 0 && text.indexOf(quote, start + 1) >= 0) start = -1;
  }
  if (start < 0) return { before: text, quote: "", after: "" };
  return {
    before: text.slice(0, start),
    quote,
    after: text.slice(start + quote.length),
  };
}

export function EvidenceViewer({
  document,
  citation,
  page,
  onPage,
  onClose,
}: {
  document: DocumentDetail | null;
  citation: Citation | null;
  page: number;
  onPage: (page: number) => void;
  onClose: () => void;
}) {
  // Text-based sources read better as text; PDFs and images open on the page render.
  const [textView, setTextView] = useState(
    () => !!document?.mime.startsWith("text/"),
  );
  const [zoom, setZoom] = useState(100);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const highlight = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (citation)
      highlight.current?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
  }, [citation, page, textView, imageLoaded]);

  if (!document)
    return (
      <aside className="evidence-pane is-empty" aria-label="Source viewer">
        <div className="evidence-placeholder">
          <div className="placeholder-page" aria-hidden="true">
            <span />
            <span />
            <span className="hl" />
            <span />
            <span className="short" />
          </div>
          <h2>Source viewer</h2>
          <p>
            Select a citation to open its page with the cited words highlighted,
            or open any document from your library.
          </p>
        </div>
      </aside>
    );

  const sourcePage = document.pages.find((p) => p.number === page);
  const active =
    citation?.document_id === document.id && citation.page === page
      ? citation
      : null;
  const parts = highlightedText(sourcePage?.text ?? "", active);
  const turn = (next: number) => {
    setImageFailed(false);
    setImageLoaded(false);
    onPage(next);
  };

  return (
    <aside className="evidence-pane" aria-label="Source viewer">
      <header className="pane-head">
        <div className="pane-title">
          <Icon name="file" size={16} />
          <strong title={document.name}>{document.name}</strong>
          <span className="tag">v{document.version}</span>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Close source viewer"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="viewer-toolbar">
        <div className="segmented" role="group" aria-label="View">
          <button
            type="button"
            className={!textView ? "active" : ""}
            aria-pressed={!textView}
            onClick={() => setTextView(false)}
          >
            <Icon name="page" size={14} /> Page
          </button>
          <button
            type="button"
            className={textView ? "active" : ""}
            aria-pressed={textView}
            onClick={() => setTextView(true)}
          >
            <Icon name="text" size={14} /> Text
          </button>
        </div>
        <span
          className="tag"
          title={
            sourcePage?.provenance === "OCR"
              ? "Text recognised from the page image with OCR"
              : "Text extracted directly from the file"
          }
        >
          {sourcePage?.provenance === "OCR_UNAVAILABLE"
            ? "OCR unavailable"
            : sourcePage?.provenance === "OCR"
              ? "OCR text"
              : "Native text"}
        </span>
        {!textView && (
          <label className="zoom">
            <span className="sr-only">Page zoom</span>
            <select
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            >
              <option value={100}>Fit width</option>
              <option value={125}>125%</option>
              <option value={150}>150%</option>
              <option value={200}>200%</option>
            </select>
          </label>
        )}
      </div>

      {sourcePage?.provenance === "OCR_UNAVAILABLE" && (
        <p className="alert info" role="status">
          This page has incomplete searchable text. Install or check Tesseract
          and reindex the document. Page view and the original file remain
          available.
        </p>
      )}
      <div className="source-scroll">
        {document.state !== "ready" ? (
          <div className="empty-block small">
            <Icon name="clock" size={20} />
            <p>
              This document is {document.state}. Its pages appear here once
              indexing finishes.
            </p>
          </div>
        ) : textView ? (
          <pre className="source-text">
            {parts.before}
            {parts.quote && <mark ref={highlight}>{parts.quote}</mark>}
            {parts.after}
          </pre>
        ) : (
          <div
            className="source-sheet"
            style={{
              width: `${zoom}%`,
              aspectRatio: `${sourcePage?.width ?? 1000} / ${sourcePage?.height ?? 1400}`,
            }}
          >
            {/* Private, authenticated page renders must bypass public image optimization/caching. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={`${document.version_id}-${page}`}
              src={`/api/v1/documents/${document.id}/pages/${page}/image`}
              alt={`Page ${page} of ${document.name}`}
              onLoad={() => {
                setImageFailed(false);
                setImageLoaded(true);
              }}
              onError={() => setImageFailed(true)}
            />
            {active?.boxes.map((box, index) => (
              <span
                key={index}
                ref={index === 0 ? highlight : undefined}
                className="evidence-highlight"
                style={{
                  left: `${box[0] * 100}%`,
                  top: `${box[1] * 100}%`,
                  width: `${(box[2] - box[0]) * 100}%`,
                  height: `${(box[3] - box[1]) * 100}%`,
                }}
              />
            ))}
            {imageFailed && (
              <p className="alert error sheet-error" role="alert">
                <Icon name="alert" size={16} />
                This page could not be rendered. Use Text view or download the
                original.
              </p>
            )}
          </div>
        )}
      </div>

      <nav className="pager" aria-label="Page navigation">
        <button
          type="button"
          className="icon-button flip"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => turn(page - 1)}
        >
          <Icon name="chevron" />
        </button>
        <span className="num">
          Page <b>{page}</b> of {document.page_count || "–"}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Next page"
          disabled={page >= document.page_count}
          onClick={() => turn(page + 1)}
        >
          <Icon name="chevron" />
        </button>
      </nav>

      {active && (
        <section className="cited-passage" aria-label="Cited passage">
          <h3>
            Cited passage
            <span className="num">
              characters {active.start}–{active.end}
            </span>
          </h3>
          <blockquote>{active.quote}</blockquote>
          <div className="cited-actions">
            <span className="muted">
              Location verified. Read the passage to judge support.
            </span>
            <a
              className="button ghost small"
              href={`/api/v1/citations/${active.id}/crop`}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="crop" size={14} /> Open evidence crop
            </a>
          </div>
        </section>
      )}

      <footer className="pane-foot">
        <span>
          Version {document.version} of {document.versions.length}
        </span>
        <a
          className="button ghost small"
          href={`/api/v1/documents/${document.id}/download`}
          aria-label="Download original source"
        >
          <Icon name="download" size={14} /> Original
        </a>
      </footer>
    </aside>
  );
}
