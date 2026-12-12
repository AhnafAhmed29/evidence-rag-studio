import { NextResponse } from "next/server";

type HealthPayload = Readonly<{
  status: "ok";
  service: string;
  version: string;
}>;

const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";
const REQUEST_TIMEOUT_MS = 3_000;

function isHealthPayload(value: unknown): value is HealthPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    candidate.status === "ok" &&
    typeof candidate.service === "string" &&
    typeof candidate.version === "string"
  );
}

export async function GET() {
  const backendUrl = process.env.BACKEND_INTERNAL_URL ?? DEFAULT_BACKEND_URL;

  try {
    const response = await fetch(new URL("/api/v1/health/live", backendUrl), {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload: unknown = await response.json();

    if (!response.ok || !isHealthPayload(payload)) {
      throw new Error("Invalid backend health response.");
    }

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { status: "unavailable" },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
