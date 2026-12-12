import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthScreen } from "./auth-screen";

afterEach(() => vi.unstubAllGlobals());

it("submits an account and hands the authenticated user back to the workspace", async () => {
  const user = { id: "owner", email: "alex@example.com", name: "Alex" };
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(user), { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  const onSignIn = vi.fn();
  render(<AuthScreen onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "Alex" },
  });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "alex@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "long-password-123" },
  });
  fireEvent.submit(
    screen
      .getByRole("button", { name: "Create workspace account" })
      .closest("form")!,
  );
  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith(user));
  expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/auth/register");
});

it("keeps the user on the form and explains authentication errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ detail: "The email or password is incorrect." }),
          { status: 401 },
        ),
      ),
  );
  render(<AuthScreen onSignIn={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The email or password is incorrect.",
  );
});
