"use client";
import { PROVIDER_NAMES } from "../lib/api";
import type { LimitNotice } from "../lib/use-provider-limits";
import { Icon } from "./icons";

const LIMIT_LINKS: Record<string, string> = {
  groq: "https://console.groq.com/docs/rate-limits",
  gemini: "https://ai.google.dev/gemini-api/docs/rate-limits",
  openai: "https://platform.openai.com/settings/organization/limits",
  anthropic: "https://console.anthropic.com/settings/limits",
};

function duration(seconds: number) {
  if (seconds < 60) return `${seconds} seconds`;
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`;
  return `${Math.floor(seconds / 3600)} hours ${Math.ceil((seconds % 3600) / 60)} minutes`;
}

export function ProviderLimitNotice({
  notice,
  remainingSeconds,
  onDismiss,
  onLocal,
}: {
  notice: LimitNotice;
  remainingSeconds: number | null;
  onDismiss: () => void;
  onLocal: () => void;
}) {
  const name = PROVIDER_NAMES[notice.provider] ?? "Provider";
  return (
    <section
      className="alert error provider-limit"
      role="alert"
      aria-label={`${name} API limit reached`}
    >
      <Icon name="alert" size={18} />
      <div className="provider-limit-content">
        <strong>{name} API limit reached</strong>
        <p>{notice.message}</p>
        <p aria-live="off">
          {remainingSeconds === null
            ? "The provider did not supply a reset time. Check your quota or plan before retrying."
            : remainingSeconds > 0
              ? `Retry available in ${duration(remainingSeconds)}.`
              : "You can retry now. The provider may still enforce other usage limits."}
        </p>
        <div className="provider-limit-actions">
          <button type="button" className="button small" onClick={onLocal}>
            Use local extractive
          </button>
          {LIMIT_LINKS[notice.provider] && (
            <a
              className="button ghost small"
              href={LIMIT_LINKS[notice.provider]}
              target="_blank"
              rel="noreferrer"
            >
              Check provider limits
            </a>
          )}
        </div>
      </div>
      <button
        type="button"
        className="icon-button small"
        aria-label="Dismiss API limit notification"
        onClick={onDismiss}
      >
        <Icon name="close" size={14} />
      </button>
    </section>
  );
}
