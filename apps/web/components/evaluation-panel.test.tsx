import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Evaluation } from "../lib/types";
import { EvaluationPanel } from "./evaluation-panel";

const ready: Evaluation = {
  id: "run",
  state: "ready",
  created_at: 1,
  error: null,
  dataset: "challenge-v2",
  embedding: "hashing-v1-384",
  reranker: "overlap",
  note: "Measured fixture",
  runs: [
    {
      mode: "hybrid",
      questions: 40,
      recall_at_5: 0.75,
      recall_at_10: 0.9,
      mrr: 0.8,
      p50_ms: 10,
      p95_ms: 30,
      reference_text_match: 0.5,
      abstention_accuracy: 0.25,
      answerable_questions: 32,
      unanswerable_questions: 8,
      confidence_intervals: { recall_at_5: [0.6, 0.9] },
    },
  ],
};
afterEach(() => vi.unstubAllGlobals());
it("submits a background evaluation, polls it, and renders measured intervals", async () => {
  const fetchMock = vi.fn(
    async (_url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify(
          init?.method === "POST"
            ? { id: "run", state: "pending", created_at: 1, error: null }
            : ready,
        ),
        { status: init?.method === "POST" ? 202 : 200 },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  function Harness() {
    const [runs, setRuns] = useState<Evaluation[]>([]);
    return <EvaluationPanel runs={runs} onRun={setRunsSingle} />;
    function setRunsSingle(run: Evaluation) {
      setRuns([run]);
    }
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "Run 40-case check" }));
  expect(await screen.findByText(/Indexing the fixture corpus/)).toBeVisible();
  expect(await screen.findByText("75.0%", {}, { timeout: 2500 })).toBeVisible();
  expect(screen.getByText("60–90% CI")).toBeVisible();
  expect(
    fetchMock.mock.calls.some(([url]) => url.endsWith("/evaluations/run")),
  ).toBe(true);
});
