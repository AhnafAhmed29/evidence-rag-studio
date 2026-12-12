import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { Citation, DocumentDetail } from "../lib/types";
import { EvidenceViewer } from "./evidence-viewer";

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
const document: DocumentDetail = {
  id: "doc",
  name: "policy.md",
  version: 1,
  version_id: "v1",
  mime: "text/markdown",
  size: 100,
  state: "ready",
  page_count: 2,
  created_at: 1,
  error: null,
  pages: [
    {
      number: 1,
      width: 1000,
      height: 1400,
      text: "West limit is 8.",
      provenance: "NATIVE_TEXT",
    },
  ],
  versions: [{ number: 1, state: "ready", size: 100 }],
};
const citation: Citation = {
  id: "cite",
  document_id: "doc",
  document_name: "policy.md",
  page: 1,
  quote: "West limit is 8.",
  provenance: "NATIVE_TEXT",
  start: 0,
  end: 16,
  boxes: [[0.1, 0.2, 0.5, 0.3]],
};

it("uses the authenticated image route and normalized source geometry", () => {
  const { container } = render(
    <EvidenceViewer
      document={{ ...document, mime: "application/pdf" }}
      citation={citation}
      page={1}
      onPage={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(
    screen.getByRole("img", { name: "Page 1 of policy.md" }),
  ).toHaveAttribute("src", "/api/v1/documents/doc/pages/1/image");
  const overlay = container.querySelector(".evidence-highlight") as HTMLElement;
  expect(overlay.style.left).toBe("10%");
  expect(overlay.style.width).toBe("40%");
  expect(screen.getByText("West limit is 8.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Text" }));
  expect(container.querySelector("pre")).toHaveTextContent("West limit is 8.");
});

it("bounds page navigation and reports the new page", () => {
  const onPage = vi.fn();
  render(
    <EvidenceViewer
      document={document}
      citation={null}
      page={1}
      onPage={onPage}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(onPage).toHaveBeenCalledWith(2);
});

it("opens text sources in Text view with the cited words marked", () => {
  const { container } = render(
    <EvidenceViewer
      document={{
        ...document,
        pages: [{ ...document.pages[0], text: "Intro. West limit is 8. End." }],
      }}
      citation={citation}
      page={1}
      onPage={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(container.querySelector("mark")).toHaveTextContent("West limit is 8.");
  expect(container.querySelector("pre")).toHaveTextContent(
    "Intro. West limit is 8. End.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Page" }));
  expect(
    screen.getByRole("img", { name: "Page 1 of policy.md" }),
  ).toBeInTheDocument();
});

it("marks the verified page offset when the same words occur twice on a page", () => {
  const quote = "West limit is 8.";
  const text = `${quote} Earlier note. ${quote}`;
  const start = text.lastIndexOf(quote);
  const { container } = render(
    <EvidenceViewer
      document={{ ...document, pages: [{ ...document.pages[0], text }] }}
      citation={{
        ...citation,
        page_start: start,
        page_end: start + quote.length,
      }}
      page={1}
      onPage={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  const mark = container.querySelector("mark");
  expect(mark).toHaveTextContent(quote);
  expect(mark?.previousSibling?.textContent).toBe(`${quote} Earlier note. `);
});

it("explains when a PDF page has no usable OCR text", () => {
  render(
    <EvidenceViewer
      document={{
        ...document,
        pages: [
          { ...document.pages[0], provenance: "OCR_UNAVAILABLE", text: "" },
        ],
      }}
      citation={null}
      page={1}
      onPage={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByText("OCR unavailable")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(
    "incomplete searchable text",
  );
});
