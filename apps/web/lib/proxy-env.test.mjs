import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { configureProxyEnvironment } from "./proxy-env.mjs";

test("local proxy loads only allowlisted settings and honors existing values", () => {
  const directory = mkdtempSync(join(tmpdir(), "ers-proxy-config-"));
  try {
    const file = join(directory, ".env");
    writeFileSync(
      file,
      [
        "BACKEND_INTERNAL_URL=http://localhost:8888",
        'ERS_PROXY_SECRET="fake proxy token"',
        "ERS_GEMINI_API_KEY=example-only",
        "ERS_DATABASE_URL=example-only",
        "NEXT_PUBLIC_EXAMPLE=example-only",
      ].join("\n"),
    );
    const env = { BACKEND_INTERNAL_URL: "http://localhost:8000" };
    configureProxyEnvironment(file, env);
    expect(env).toEqual({
      BACKEND_INTERNAL_URL: "http://localhost:8000",
      ERS_PROXY_SECRET: "fake proxy token",
    });
    configureProxyEnvironment(join(directory, "missing"), env);
    expect(env.BACKEND_INTERNAL_URL).toBe("http://localhost:8000");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
