"use client";
import { useState } from "react";
import { api, errorMessage, MODE_NAMES, PROVIDER_NAMES } from "../lib/api";
import type { Answer, Citation } from "../lib/types";
import { Icon } from "./icons";

export function AnswerView({
  answer,
  activeCitation,
  onCitation,
}: {
  answer: Answer;
  activeCitation?: string | null;
  onCitation: (citation: Citation) => void;
}) {
  const [diagnostics, setDiagnostics] = useState(false);
  const [feedback, setFeedback] = useState(0);
  const [error, setError] = useState("");
  const { diagnostics: run } = answer;
  const extractive = run.provider === "extractive";

  async function rate(rating: number) {
    setError("");
    try {
      await api(`/answers/${answer.id}/feedback`, {
        method: "POST",
        body: JSON.stringify({ rating }),
      });
      setFeedback(rating);
    } catch (error) {
      setError(errorMessage(error, "Feedback could not be saved."));
    }
  }

  return (
    <article className="answer">
      <header className="answer-head">
        <h1>{answer.question}</h1>
        <ul className="answer-meta" aria-label="Answer details">
          <li>
            <Icon name={extractive ? "text" : "layers"} size={14} />
            {extractive ? "Extractive answer" : "Generated answer"}
          </li>
          <li>{MODE_NAMES[run.mode] ?? run.mode}</li>
          <li>
            {run.candidate_count} passage
            {run.candidate_count !== 1 ? "s" : ""} retrieved
          </li>
          <li className="num">{Math.round(run.total_ms)} ms</li>
        </ul>
      </header>

      {answer.insufficient_evidence ? (
        <div className="empty-block">
          <Icon name="search" size={22} />
          <h2>The selected sources don’t answer this.</h2>
          <p>
            Try a more specific question, include another source, or add a
            document that covers the topic.
          </p>
        </div>
      ) : (
        <ol className="claims">
          {answer.claims.map((claim, index) => {
            const active = claim.citations.some(
              (citation) => citation.id === activeCitation,
            );
            return (
              <li className={active ? "claim active" : "claim"} key={index}>
                <p className="claim-text">{claim.text}</p>
                <div className="claim-foot">
                  {claim.citations.map((citation, citationIndex) => (
                    <button
                      type="button"
                      className={
                        citation.id === activeCitation
                          ? "citation-chip active"
                          : "citation-chip"
                      }
                      aria-label={`Open citation ${index + 1} from ${citation.document_name}, page ${citation.page}`}
                      aria-pressed={citation.id === activeCitation}
                      key={citation.id}
                      onClick={() => onCitation(citation)}
                    >
                      <span className="cite-marker">
                        {index + 1}
                        {claim.citations.length > 1
                          ? `.${citationIndex + 1}`
                          : ""}
                      </span>
                      <span className="citation-name">
                        {citation.document_name}
                      </span>
                      <span className="citation-page">p. {citation.page}</span>
                    </button>
                  ))}
                  {claim.support_status === "EXACT_QUOTE" ? (
                    <span className="support-pill exact">
                      <Icon name="check" size={13} /> Exact source quote
                    </span>
                  ) : (
                    <span
                      className="support-pill unverified"
                      title="The cited location is valid, but whether it fully supports this sentence has not been checked."
                    >
                      <Icon name="alert" size={13} /> Support not verified
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="answer-caution">
        {extractive
          ? "These sentences are quoted verbatim from your sources. Judge whether they are relevant and complete."
          : "Citation locations are validated. Whether each source fully supports its sentence has not been checked."}
      </p>

      <div className="answer-actions">
        <button
          type="button"
          className="button ghost"
          aria-expanded={diagnostics}
          onClick={() => setDiagnostics(!diagnostics)}
        >
          <Icon name="settings" size={16} />
          {diagnostics ? "Hide retrieval" : "Inspect retrieval"}
        </button>
        <div className="feedback">
          <span>
            {feedback ? "Thanks — feedback saved" : "Was this useful?"}
          </span>
          <button
            type="button"
            className={feedback === 1 ? "icon-button selected" : "icon-button"}
            aria-label="Answer was useful"
            aria-pressed={feedback === 1}
            onClick={() => void rate(1)}
          >
            <Icon name="thumb" size={16} />
          </button>
          <button
            type="button"
            className={feedback === -1 ? "icon-button selected" : "icon-button"}
            aria-label="Answer was not useful"
            aria-pressed={feedback === -1}
            onClick={() => void rate(-1)}
          >
            <Icon
              name="thumb"
              size={16}
              style={{ transform: "rotate(180deg)" }}
            />
          </button>
        </div>
      </div>
      {error && (
        <p className="alert error" role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}

      {diagnostics && (
        <section className="retrieval" aria-label="Retrieval record">
          <header>
            <h2>Retrieval record</h2>
            <dl>
              <div>
                <dt>Mode</dt>
                <dd>{MODE_NAMES[run.mode] ?? run.mode}</dd>
              </div>
              <div>
                <dt>Embedding</dt>
                <dd>{run.embedding}</dd>
              </div>
              <div>
                <dt>Answer</dt>
                <dd>{PROVIDER_NAMES[run.provider] ?? run.provider}</dd>
              </div>
              <div>
                <dt>Retrieval</dt>
                <dd className="num">{run.retrieval_ms.toFixed(1)} ms</dd>
              </div>
            </dl>
          </header>
          <ol className="candidates">
            {answer.candidates.map((candidate, index) => (
              <li key={candidate.passage_id}>
                <details>
                  <summary>
                    <span className="rank num">{index + 1}</span>
                    <span className="candidate-name">
                      {candidate.document_name}
                      <small>p. {candidate.page}</small>
                    </span>
                    <span
                      className="ranks num"
                      title="Lexical rank / vector rank"
                    >
                      L {candidate.lexical_rank ?? "–"}
                      <span>V {candidate.vector_rank ?? "–"}</span>
                    </span>
                    <Icon name="chevron" size={14} className="disclosure" />
                  </summary>
                  <p>{candidate.text}</p>
                  <div className="candidate-scores num">
                    Score {candidate.score.toFixed(6)}
                    {candidate.rerank_score !== null
                      ? ` · Rerank ${candidate.rerank_score.toFixed(3)}`
                      : ""}
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
