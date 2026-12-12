"use client";
import { useEffect, useState } from "react";
import { api, errorMessage, MODE_NAMES } from "../lib/api";
import type { Evaluation } from "../lib/types";
import { Icon } from "./icons";

function Ratio({
  value,
  percent = true,
  interval,
}: {
  value: number;
  percent?: boolean;
  interval?: [number, number];
}) {
  return (
    <span
      className="ratio"
      title={
        interval
          ? `95% bootstrap interval: ${interval[0].toFixed(3)}–${interval[1].toFixed(3)}`
          : undefined
      }
    >
      <span className="num">
        {percent ? `${(value * 100).toFixed(1)}%` : value.toFixed(3)}
      </span>
      {interval && (
        <small className="muted num">
          {(interval[0] * 100).toFixed(0)}–{(interval[1] * 100).toFixed(0)}% CI
        </small>
      )}
      <span className="ratio-track" aria-hidden="true">
        <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </span>
    </span>
  );
}

export function EvaluationPanel({
  runs,
  onRun,
}: {
  runs: Evaluation[];
  onRun: (run: Evaluation) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const active = runs.find((run) =>
    ["pending", "processing"].includes(run.state),
  );
  const latest = runs.find(
    (run) => (run.state === "ready" || !run.state) && run.runs?.length,
  );
  const failed = runs[0]?.state === "failed" ? runs[0] : undefined;
  const busy = submitting || !!active;
  const activeId = active?.id;
  useEffect(() => {
    if (!activeId) return;
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function poll() {
      try {
        const run = await api<Evaluation>(`/evaluations/${activeId}`, {
          signal: controller.signal,
        });
        if (!mounted) return;
        onRun(run);
        setError("");
        if (["pending", "processing"].includes(run.state))
          timer = setTimeout(() => void poll(), 2000);
      } catch (error) {
        if (!mounted) return;
        setError(
          errorMessage(
            error,
            "Could not refresh evaluation progress. Retrying…",
          ),
        );
        timer = setTimeout(() => void poll(), 4000);
      }
    }
    timer = setTimeout(() => void poll(), 500);
    return () => {
      mounted = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeId, onRun]);

  async function run() {
    setSubmitting(true);
    setError("");
    try {
      onRun(await api<Evaluation>("/evaluations", { method: "POST" }));
    } catch (error) {
      setError(errorMessage(error, "Evaluation failed."));
    } finally {
      setSubmitting(false);
    }
  }

  function download() {
    if (!latest) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(latest, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "evidence-evaluation.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="evaluation">
      <header className="page-head">
        <div>
          <h1>Retrieval evaluation</h1>
          <p className="lede">
            Runs 40 checked-in questions against an isolated sample collection
            in all four retrieval modes, then records what was measured.
          </p>
        </div>
        <div className="page-actions">
          {latest && (
            <button type="button" className="button" onClick={download}>
              <Icon name="download" size={16} /> Export JSON
            </button>
          )}
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={() => void run()}
          >
            <Icon
              name={busy ? "refresh" : "chart"}
              size={16}
              className={busy ? "spin" : undefined}
            />
            {busy ? "Running the check…" : "Run 40-case check"}
          </button>
        </div>
      </header>

      {(error || failed?.error) && (
        <p className="alert error" role="alert">
          <Icon name="alert" size={16} />
          {error || failed?.error}
        </p>
      )}
      {busy && (
        <p className="alert info" role="status">
          <Icon name="clock" size={16} />
          Indexing the fixture corpus and measuring each retrieval mode. This
          continues in the background; semantic models may take longer. You can
          leave this tab and return.
        </p>
      )}

      {latest ? (
        <>
          <div className="card">
            <div className="card-head">
              <div>
                <h2>Latest run</h2>
                <p className="muted">
                  {latest.dataset} — {latest.runs?.[0]?.questions ?? 0}{" "}
                  questions, recorded{" "}
                  {new Date(latest.created_at * 1000).toLocaleString()}
                </p>
              </div>
              {runs.length > 1 && (
                <span className="tag">{runs.length} runs saved</span>
              )}
            </div>
            <div className="table-scroll">
              <table className="metrics">
                <thead>
                  <tr>
                    <th scope="col">Retrieval mode</th>
                    <th scope="col">Recall@5</th>
                    <th scope="col">Recall@10</th>
                    <th scope="col">MRR</th>
                    <th scope="col">Abstention</th>
                    <th scope="col" className="right">
                      P50 latency
                    </th>
                    <th scope="col" className="right">
                      P95 latency
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {latest.runs?.map((run) => (
                    <tr key={run.mode}>
                      <th scope="row">{MODE_NAMES[run.mode] ?? run.mode}</th>
                      <td>
                        <Ratio
                          value={run.recall_at_5}
                          interval={run.confidence_intervals?.recall_at_5}
                        />
                      </td>
                      <td>
                        <Ratio
                          value={run.recall_at_10}
                          interval={run.confidence_intervals?.recall_at_10}
                        />
                      </td>
                      <td>
                        <Ratio
                          value={run.mrr}
                          percent={false}
                          interval={run.confidence_intervals?.mrr}
                        />
                      </td>
                      <td>
                        {run.abstention_accuracy == null ? (
                          "—"
                        ) : (
                          <Ratio
                            value={run.abstention_accuracy}
                            interval={
                              run.confidence_intervals?.abstention_accuracy
                            }
                          />
                        )}
                      </td>
                      <td className="right num">{run.p50_ms.toFixed(1)} ms</td>
                      <td className="right num">{run.p95_ms.toFixed(1)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="fact-grid">
            <div className="card">
              <h3>Configuration measured</h3>
              <dl className="facts">
                <div>
                  <dt>Embedding</dt>
                  <dd>{latest.embedding}</dd>
                </div>
                <div>
                  <dt>Reranker</dt>
                  <dd>{latest.reranker}</dd>
                </div>
              </dl>
            </div>
            <div className="card">
              <h3>Not measured</h3>
              <p className="muted">
                Human citation precision, unsupported-claim rate, and answer
                correctness need labelled judgments. Exact quotes alone do not
                show that a source supports a claim.
              </p>
            </div>
          </div>
          <p className="footnote">{latest.note}</p>
        </>
      ) : (
        <div className="empty-block large">
          <Icon name="chart" size={26} />
          <h2>No measurements yet</h2>
          <p>
            Run the check to record real results. The table stays empty until
            then — no example scores are shown.
          </p>
        </div>
      )}

      <details className="method">
        <summary>
          How to read these numbers
          <Icon name="chevron" size={14} className="disclosure" />
        </summary>
        <p>
          Recall@k averages the fraction of each question’s reference passages
          found in the first k results. Unanswerable questions are excluded from
          recall and MRR. Abstention measures how often the local answerer
          declines the eight unanswerable questions. MRR averages 1 / rank of
          the first matching passage. Latency covers retrieval plus extractive
          answering on this machine. The 40 synthetic cases include direct
          questions, paraphrases, multiple sources, distractors, and
          unanswerable questions. Intervals use 2,000 question-level bootstrap
          samples. These checks do not establish general answer quality.
        </p>
      </details>
    </section>
  );
}
