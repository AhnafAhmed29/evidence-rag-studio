import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { useProviderLimits } from "./use-provider-limits";

afterEach(() => vi.useRealTimers());

function limited(provider = "groq", delay: number | null = 65) {
  return new ApiError("Usage limit reached.", 429, {
    provider,
    code: delay === null ? "provider_quota_exhausted" : "provider_rate_limited",
    retryAfterSeconds: delay,
  });
}

it("keeps notices beyond toast expiry, counts down, and never retries automatically", () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useProviderLimits("groq"));
  act(() => {
    result.current.capture(limited());
  });
  expect(result.current.blocked).toBe(true);
  expect(result.current.remainingSeconds).toBe(65);
  act(() => vi.advanceTimersByTime(6000));
  expect(result.current.notice?.provider).toBe("groq");
  expect(result.current.remainingSeconds).toBe(59);
  act(() => vi.advanceTimersByTime(59000));
  expect(result.current.blocked).toBe(false);
  expect(result.current.remainingSeconds).toBe(0);
  // No request callback exists: time passing can only update the local countdown.
  expect(result.current.notice).not.toBeNull();
  act(() => {
    result.current.recovered("groq");
  });
  expect(result.current.notice).toBeNull();
});

it("dismissal does not bypass a provider delay; switching providers stays available", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(
    ({ provider }) => useProviderLimits(provider),
    {
      initialProps: { provider: "groq" },
    },
  );
  act(() => {
    result.current.capture(limited());
    result.current.dismiss();
  });
  expect(result.current.notice).toBeNull();
  expect(result.current.blocked).toBe(true);
  rerender({ provider: "extractive" });
  expect(result.current.blocked).toBe(false);
  rerender({ provider: "gemini" });
  act(() => {
    result.current.capture(limited("gemini", null));
  });
  expect(result.current.remainingSeconds).toBeNull();
  expect(result.current.blocked).toBe(false);
  act(() => {
    result.current.recovered("gemini");
  });
  rerender({ provider: "groq" });
  expect(result.current.blocked).toBe(true);
});

it("does not turn session or configuration failures into quota notices", () => {
  const { result } = renderHook(() => useProviderLimits("gemini"));
  expect(result.current.capture(new ApiError("Bad key", 422))).toBe(false);
  expect(result.current.capture(new Error("Network error"))).toBe(false);
  expect(result.current.notice).toBeNull();
});
