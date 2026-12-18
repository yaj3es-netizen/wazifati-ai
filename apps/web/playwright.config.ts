import { defineConfig, devices } from "@playwright/test";

// Local servers must never go through an outbound HTTP proxy.
process.env.NO_PROXY = process.env.no_proxy = ["127.0.0.1", "localhost", process.env.NO_PROXY].filter(Boolean).join(",");

const MOCK_PORT = Number(process.env.MOCK_PORT ?? 4010);
const WEB_PORT = Number(process.env.WEB_PORT ?? 3100);
// Set REAL_API=http://127.0.0.1:8000 to also run the smoke suite against a locally running FastAPI backend.
const REAL_API = process.env.REAL_API;
const REAL_WEB_PORT = WEB_PORT + 1;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } }, testIgnore: /real-backend/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /(screens|mobile)\.spec\.ts/ },
    ...(REAL_API ? [{ name: "real-backend", testMatch: /real-backend\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${REAL_WEB_PORT}` } }] : []),
  ],
  webServer: [
    { command: `node mock/server.mjs`, url: `http://127.0.0.1:${MOCK_PORT}/__mock/health`, env: { MOCK_PORT: String(MOCK_PORT) }, reuseExistingServer: !process.env.CI },
    { command: `node scripts/serve-standalone.mjs`, url: `http://127.0.0.1:${WEB_PORT}/onboarding`, env: { PORT: String(WEB_PORT), API_ORIGIN: `http://127.0.0.1:${MOCK_PORT}` }, reuseExistingServer: !process.env.CI, timeout: 60_000 },
    ...(REAL_API ? [{ command: `node scripts/serve-standalone.mjs`, url: `http://127.0.0.1:${REAL_WEB_PORT}/onboarding`, env: { PORT: String(REAL_WEB_PORT), API_ORIGIN: REAL_API }, reuseExistingServer: !process.env.CI, timeout: 60_000 }] : []),
  ],
});
