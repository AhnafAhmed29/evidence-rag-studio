import { defineConfig, devices } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const data = mkdtempSync(path.join(tmpdir(), "ers-browser-"));
const python =
  process.env.ERS_E2E_PYTHON ??
  path.resolve(
    "services/backend/.venv",
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  expect: { timeout: 20000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3011",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-light",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
        colorScheme: "light",
      },
    },
    {
      name: "desktop-dark",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
        colorScheme: "dark",
      },
    },
    {
      name: "mobile-light",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        colorScheme: "light",
      },
    },
    {
      name: "mobile-dark",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
      },
    },
  ],
  webServer: [
    {
      command: `"${python}" -m uvicorn app.main:app --host 127.0.0.1 --port 8011 --no-access-log`,
      cwd: "services/backend",
      url: "http://127.0.0.1:8011/api/v1/health/live",
      reuseExistingServer: false,
      env: {
        ERS_ENVIRONMENT: "test",
        ERS_DATA_DIR: data,
        ERS_DATABASE_URL: "",
        ERS_MIGRATION_DATABASE_URL: "",
        ERS_AUTO_MIGRATE: "true",
        ERS_STORAGE: "local",
        ERS_QUEUE: "local",
        ERS_EMBEDDING: "hashing",
        ERS_EMBEDDING_DIMENSIONS: "384",
        ERS_RERANKER: "overlap",
        ERS_COOKIE_SECURE: "false",
        ERS_ALLOWED_ORIGINS: "http://127.0.0.1:3011",
        ERS_PROXY_SECRET: "browser-test-proxy",
        ERS_OPENAI_API_KEY: "",
        ERS_ANTHROPIC_API_KEY: "",
        ERS_GROQ_API_KEY: "",
        ERS_GEMINI_API_KEY: "",
        ERS_OLLAMA_MODEL: "",
      },
    },
    {
      command:
        "npm run start --workspace @evidence-rag-studio/web -- --port 3011",
      url: "http://127.0.0.1:3011",
      reuseExistingServer: false,
      env: {
        BACKEND_INTERNAL_URL: "http://127.0.0.1:8011",
        ERS_PROXY_SECRET: "browser-test-proxy",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
