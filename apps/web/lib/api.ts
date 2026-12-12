export type ProviderLimitDetails = {
  provider: string;
  code: "provider_rate_limited" | "provider_quota_exhausted";
  retryAfterSeconds: number | null;
};

function retrySeconds(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 31 * 86400
    ? Math.ceil(value)
    : null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public readonly limit: ProviderLimitDetails | null = null,
  ) {
    super(message);
  }
}

/** Fired when an authenticated request returns 401 so the shell can show sign-in again. */
export const UNAUTHORIZED_EVENT = "ers-unauthorized";

function csrfToken(): string {
  if (typeof document === "undefined") return "";
  const cookie = document.cookie
    .split("; ")
    .find((value) => value.startsWith("ers_csrf="));
  return cookie ? decodeURIComponent(cookie.slice("ers_csrf=".length)) : "";
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (options.method && !["GET", "HEAD"].includes(options.method)) {
    headers.set("X-CSRF-Token", csrfToken());
  }
  const response = await fetch("/api/v1" + path, {
    ...options,
    headers,
    cache: "no-store",
  });
  if (!response.ok) {
    let message = "The request could not be completed.";
    let limit: ProviderLimitDetails | null = null;
    try {
      const body: unknown = await response.json();
      if (body && typeof body === "object" && "detail" in body) {
        const detail = (body as { detail: unknown }).detail;
        if (typeof detail === "string") message = detail;
        else if (detail && typeof detail === "object") {
          const value = detail as Record<string, unknown>;
          message =
            typeof value.message === "string"
              ? value.message
              : "Please check the information you entered.";
          if (
            response.status === 429 &&
            typeof value.provider === "string" &&
            ["groq", "gemini", "openai", "anthropic", "ollama"].includes(
              value.provider,
            ) &&
            ["provider_rate_limited", "provider_quota_exhausted"].includes(
              String(value.code),
            )
          ) {
            const header = response.headers.get("retry-after");
            const seconds = header?.trim()
              ? retrySeconds(Number(header))
              : null;
            limit = {
              provider: value.provider,
              code: value.code as ProviderLimitDetails["code"],
              retryAfterSeconds:
                retrySeconds(value.retry_after_seconds) ?? seconds,
            };
          }
        } else message = "Please check the information you entered.";
      }
    } catch {
      /* The proxy may be unavailable; keep a safe, readable error. */
    }
    if (
      response.status === 401 &&
      !path.startsWith("/auth/") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(message, response.status, limit);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function readableSize(bytes: number): string {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1048576).toFixed(1)} MB`;
}

export function relativeTime(seconds: number, now = Date.now()): string {
  const delta = Math.max(0, Math.round(now / 1000 - seconds));
  if (delta < 60) return "just now";
  if (delta < 3600) return `${Math.floor(delta / 60)} min ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)} h ago`;
  if (delta < 86400 * 7) return `${Math.floor(delta / 86400)} d ago`;
  return new Date(seconds * 1000).toLocaleDateString();
}

export function fileKind(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "pdf") return "PDF";
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) return "IMG";
  if (["html", "htm"].includes(extension)) return "HTML";
  if (extension === "md") return "MD";
  return "TXT";
}

export const MODE_NAMES: Record<string, string> = {
  lexical: "Lexical",
  vector: "Vector",
  hybrid: "Hybrid (RRF)",
  hybrid_rerank: "Hybrid + rerank",
};

export const PROVIDER_NAMES: Record<string, string> = {
  extractive: "Local extractive",
  ollama: "Local Ollama",
  openai: "OpenAI",
  anthropic: "Anthropic",
  groq: "Groq",
  gemini: "Google Gemini",
};
