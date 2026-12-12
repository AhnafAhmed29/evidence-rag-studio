import { afterEach, expect, it, vi } from "vitest";
import {
  api,
  ApiError,
  fileKind,
  relativeTime,
  UNAUTHORIZED_EVENT,
} from "./api";

afterEach(() => vi.unstubAllGlobals());

it("signals an expired session for private routes but not for sign-in", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ detail: "Please sign in." }), {
          status: 401,
        }),
    ),
  );
  const listener = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  await expect(api("/documents")).rejects.toBeInstanceOf(ApiError);
  await expect(api("/auth/login", { method: "POST" })).rejects.toThrow(
    "Please sign in.",
  );
  window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("formats relative times and file kinds for the library", () => {
  const now = 1_000_000_000_000;
  expect(relativeTime(now / 1000 - 5, now)).toBe("just now");
  expect(relativeTime(now / 1000 - 600, now)).toBe("10 min ago");
  expect(relativeTime(now / 1000 - 7200, now)).toBe("2 h ago");
  expect(fileKind("scan.JPEG")).toBe("IMG");
  expect(fileKind("paper.pdf")).toBe("PDF");
  expect(fileKind("notes")).toBe("TXT");
});

it.each([
  ["groq", "provider_rate_limited", 12.2, "99", 13],
  ["gemini", "provider_quota_exhausted", null, null, null],
  ["gemini", "provider_rate_limited", null, "4", 4],
  ["groq", "provider_rate_limited", -2, "-1", null],
] as const)(
  "preserves structured %s limits without inventing a reset time (%s)",
  async (provider, code, delay, header, expected) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              detail: {
                provider,
                code,
                message: "Usage limit reached.",
                retry_after_seconds: delay,
              },
            }),
            { status: 429, headers: header ? { "Retry-After": header } : {} },
          ),
      ),
    );
    const error = await api("/answers", { method: "POST" }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: "Usage limit reached.",
      status: 429,
      limit: { provider, code, retryAfterSeconds: expected },
    });
  },
);

it("keeps an application throttle separate from an upstream provider limit", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ detail: "Too many requests." }), {
          status: 429,
          headers: { "Retry-After": "3" },
        }),
    ),
  );
  await expect(api("/answers")).rejects.toMatchObject({
    message: "Too many requests.",
    limit: null,
  });
});

it("shows provider configuration errors without expiring the app session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            detail: {
              provider: "gemini",
              code: "provider_authentication_failed",
              message: "Check the server API key.",
            },
          }),
          { status: 422 },
        ),
    ),
  );
  const listener = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  await expect(api("/answers")).rejects.toMatchObject({
    message: "Check the server API key.",
    limit: null,
  });
  window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  expect(listener).not.toHaveBeenCalled();
});
