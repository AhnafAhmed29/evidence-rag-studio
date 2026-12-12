import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { Workspace } from "./workspace";

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => vi.unstubAllGlobals());

it("runs the question-to-citation workflow and lets the reader inspect source text", async () => {
  const document = {
    id: "doc",
    name: "policy.md",
    version: 1,
    version_id: "v1",
    mime: "text/markdown",
    size: 120,
    state: "ready",
    page_count: 1,
    created_at: 1,
    error: null,
  };
  const citation = {
    id: "cite",
    document_id: "doc",
    document_name: "policy.md",
    page: 1,
    quote: "The West limit is 8 units.",
    provenance: "NATIVE_TEXT",
    start: 0,
    end: 26,
    boxes: [[0.1, 0.1, 0.6, 0.13]],
  };
  const answer = {
    id: "answer",
    question: "What is the West limit?",
    insufficient_evidence: false,
    created_at: 1,
    claims: [
      {
        text: "The West limit is 8 units.",
        support_status: "EXACT_QUOTE",
        citations: [citation],
      },
    ],
    candidates: [
      {
        passage_id: "p1",
        document_name: "policy.md",
        page: 1,
        text: "The West limit is 8 units.",
        lexical_rank: 1,
        vector_rank: 1,
        score: 0.032,
        rerank_score: null,
      },
    ],
    diagnostics: {
      mode: "hybrid",
      provider: "extractive",
      embedding: "hashing-v1-384",
      reranker: null,
      total_ms: 12,
      retrieval_ms: 4,
      candidate_count: 1,
      input_tokens: 0,
      output_tokens: 0,
      estimated_cost_usd: 0,
    },
  };
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    let value: unknown = {};
    if (url.endsWith("/auth/me"))
      value = { id: "owner", name: "Alex", email: "alex@example.com" };
    else if (url.endsWith("/capabilities"))
      value = {
        providers: ["extractive"],
        embedding: "hashing-v1-384",
        reranker: "overlap",
        storage: "local",
        queue: "local",
        max_upload_mb: 20,
        max_pages: 60,
        version: "1.0.0",
      };
    else if (url.endsWith("/documents")) value = [document];
    else if (url.endsWith("/evaluations")) value = [];
    else if (url.endsWith("/answers"))
      value = options?.method === "POST" ? answer : [];
    else if (url.endsWith("/citations/cite")) value = citation;
    else if (url.endsWith("/documents/doc"))
      value = {
        ...document,
        pages: [
          {
            number: 1,
            width: 1000,
            height: 1400,
            text: citation.quote,
            provenance: "NATIVE_TEXT",
          },
        ],
        versions: [{ number: 1, state: "ready", size: 120 }],
      };
    return new Response(JSON.stringify(value), {
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<Workspace />);
  expect(
    await screen.findByLabelText("Include policy.md in search"),
  ).toBeChecked();
  fireEvent.change(screen.getByLabelText("Ask your sources a question"), {
    target: { value: "What is the West limit?" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ask question" }));
  expect(
    await screen.findByText("The West limit is 8 units."),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Open citation 1 from policy.md, page 1",
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByLabelText("Source viewer").querySelector("mark"),
    ).toHaveTextContent(citation.quote),
  );
  const viewer = screen.getByLabelText("Source viewer");
  expect(
    screen.getByRole("button", {
      name: "Open citation 1 from policy.md, page 1",
    }),
  ).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(within(viewer).getByRole("button", { name: "Page" }));
  expect(
    await screen.findByRole("img", { name: "Page 1 of policy.md" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Inspect retrieval" }));
  expect(screen.getByText(/Score 0.032000/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Workspace settings" }));
  await waitFor(() =>
    expect(
      screen
        .getByRole("heading", { name: "Workspace settings" })
        .closest("dialog"),
    ).toHaveAttribute("open"),
  );
  expect(screen.getByText("local / local")).toBeInTheDocument();
});

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

it("returns to sign-in with an explanation when the session expires", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/auth/me")
        ? jsonResponse({ id: "owner", name: "Alex", email: "a@example.com" })
        : jsonResponse({ detail: "Your session expired." }, 401),
    ),
  );
  render(<Workspace />);
  expect(
    await screen.findByText("Your session expired. Sign in again to continue."),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Welcome back." })).toBeVisible();
});

it("uploads a dropped file and offers document actions from a menu", async () => {
  const doc = {
    id: "doc",
    name: "notes.txt",
    version: 1,
    version_id: "v1",
    mime: "text/plain",
    size: 10,
    state: "ready",
    page_count: 1,
    created_at: 1,
    error: null,
  };
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith("/auth/me"))
      return jsonResponse({ id: "o", name: "Alex", email: "a@example.com" });
    if (url.endsWith("/documents") && options?.method === "POST")
      return jsonResponse({ ...doc, duplicate: false }, 202);
    if (url.endsWith("/documents")) return jsonResponse([doc]);
    if (url.endsWith("/capabilities"))
      return jsonResponse({
        providers: ["extractive"],
        embedding: "hashing-v1-384",
        reranker: "overlap",
        storage: "local",
        queue: "local",
        max_upload_mb: 20,
        max_pages: 60,
        version: "1.0.0",
      });
    return jsonResponse([]);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<Workspace />);
  const library = await screen.findByLabelText("Document collection");
  await screen.findByLabelText("Include notes.txt in search");
  const file = new File(["hello"], "notes.txt", { type: "text/plain" });
  fireEvent.drop(library, {
    dataTransfer: { files: [file], types: ["Files"] },
  });
  expect(
    await screen.findByText("notes.txt was uploaded and is being indexed."),
  ).toBeInTheDocument();
  const upload = fetchMock.mock.calls.find(
    ([url, options]) =>
      url.endsWith("/documents") && options?.method === "POST",
  );
  expect((upload?.[1]?.body as FormData).get("file")).toBeInstanceOf(File);

  fireEvent.click(
    screen.getByRole("button", { name: "Actions for notes.txt" }),
  );
  expect(
    screen.getByRole("menuitem", { name: "Download original" }),
  ).toHaveAttribute("href", "/api/v1/documents/doc/download");
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete document" }));
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen
        .getByRole("heading", { name: "Delete notes.txt?" })
        .closest("dialog"),
    ).toHaveAttribute("open"),
  );
});

it.each([
  ["groq", "Groq", "provider_rate_limited", 20],
  ["gemini", "Google Gemini", "provider_quota_exhausted", null],
] as const)(
  "shows a persistent %s limit, preserves the question, and offers local mode",
  async (provider, name, code, delay) => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith("/auth/me"))
        return jsonResponse({
          id: "owner",
          name: "Alex",
          email: "alex@example.com",
        });
      if (url.endsWith("/capabilities"))
        return jsonResponse({
          providers: ["extractive", "groq", "gemini"],
          embedding: "hashing-v1-384",
          reranker: "overlap",
          storage: "local",
          queue: "local",
          max_upload_mb: 20,
          max_pages: 60,
          version: "1.0.0",
        });
      if (url.endsWith("/documents"))
        return jsonResponse([
          {
            id: "doc",
            name: "policy.md",
            version: 1,
            version_id: "v1",
            mime: "text/markdown",
            size: 100,
            state: "ready",
            page_count: 1,
            created_at: 1,
            error: null,
          },
        ]);
      if (url.endsWith("/answers") && options?.method === "POST")
        return jsonResponse(
          {
            detail: {
              provider,
              code,
              message: `${name} API usage limit reached.`,
              retry_after_seconds: delay,
            },
          },
          429,
        );
      return jsonResponse([]);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<Workspace />);
    await screen.findByLabelText("Include policy.md in search");
    fireEvent.change(screen.getByLabelText("Answer provider"), {
      target: { value: provider },
    });
    expect(screen.getByRole("option", { name })).toBeInTheDocument();
    const question = screen.getByLabelText("Ask your sources a question");
    fireEvent.change(question, {
      target: { value: "What is the West limit?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask question" }));
    const notice = await screen.findByRole("alert", {
      name: `${name} API limit reached`,
    });
    expect(notice).toHaveTextContent(
      delay === null ? "did not supply a reset time" : "Retry available in",
    );
    expect(question).toHaveValue("What is the West limit?");
    expect(question).toBeEnabled();
    if (delay !== null) {
      expect(
        screen.getByRole("button", { name: "Ask question" }),
      ).toBeDisabled();
      fireEvent.keyDown(question, { key: "Enter", ctrlKey: true });
    }
    const posts = () =>
      fetchMock.mock.calls.filter(
        ([url, options]) =>
          url.endsWith("/answers") && options?.method === "POST",
      );
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1]?.body as string).provider).toBe(provider);
    expect(
      within(notice).getByRole("link", { name: "Check provider limits" }),
    ).toHaveAttribute(
      "href",
      provider === "groq"
        ? "https://console.groq.com/docs/rate-limits"
        : "https://ai.google.dev/gemini-api/docs/rate-limits",
    );
    fireEvent.click(
      within(notice).getByRole("button", { name: "Use local extractive" }),
    );
    expect(screen.getByLabelText("Answer provider")).toHaveValue("extractive");
    expect(screen.getByRole("button", { name: "Ask question" })).toBeEnabled();
    expect(question).toHaveValue("What is the West limit?");
    expect(posts()).toHaveLength(1);
  },
);
