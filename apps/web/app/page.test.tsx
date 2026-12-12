import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "./page";

afterEach(() => vi.unstubAllGlobals());

it("asks for an account before showing private collection data", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Please sign in." }), {
        status: 401,
      }),
    ),
  );
  render(<HomePage />);
  expect(
    await screen.findByRole("heading", { name: "Start your collection." }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Email address")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Ask question" }),
  ).not.toBeInTheDocument();
});

it("provides a recoverable offline state when the backend is unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("Backend unavailable")),
  );
  render(<HomePage />);
  expect(
    await screen.findByRole("heading", { name: "The workspace is offline." }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Retry connection" }),
  ).toBeInTheDocument();
});
