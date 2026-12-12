"use client";
import { useCallback, useEffect, useState } from "react";
import { ApiError, type ProviderLimitDetails } from "./api";

export type LimitNotice = ProviderLimitDetails & {
  message: string;
  retryAt: number | null;
};

/** Provider delays are advisory; a countdown never promises that a daily quota has reset. */
export function useProviderLimits(provider: string) {
  const [limits, setLimits] = useState<Record<string, LimitNotice>>({});
  const [visibleProvider, setVisibleProvider] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const waiting = Object.values(limits).some(
    (limit) => limit.retryAt !== null && limit.retryAt > now,
  );
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  const capture = useCallback((error: unknown) => {
    if (!(error instanceof ApiError) || !error.limit) return false;
    const received = Date.now();
    const limit = error.limit;
    setNow(received);
    setLimits((previous) => ({
      ...previous,
      [limit.provider]: {
        ...limit,
        message: error.message,
        retryAt:
          limit.retryAfterSeconds === null
            ? null
            : received + limit.retryAfterSeconds * 1000,
      },
    }));
    setVisibleProvider(limit.provider);
    return true;
  }, []);
  const recovered = useCallback((name: string) => {
    setLimits((previous) => {
      const next = { ...previous };
      delete next[name];
      return next;
    });
    setVisibleProvider((previous) => (previous === name ? null : previous));
  }, []);
  const notice = visibleProvider ? (limits[visibleProvider] ?? null) : null;
  const selected = limits[provider];
  return {
    capture,
    recovered,
    notice,
    dismiss: () => setVisibleProvider(null),
    blocked: !!selected && selected.retryAt !== null && selected.retryAt > now,
    remainingSeconds:
      notice?.retryAt === null || !notice
        ? null
        : Math.max(0, Math.ceil((notice.retryAt - now) / 1000)),
  };
}
