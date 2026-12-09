import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

if (process.env.FIREBASE_ADMIN_PROJECT_ID !== "demo-presupuesto-e2e"
  || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8085"
  || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
  throw new Error("Run E2E with npm run test:e2e; only local demo emulators are supported.");
}

// Keep bundled Firefox bookkeeping isolated from an installed personal profile
// on macOS. Linux CI uses the normal browser environment.
const firefoxEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) if (value !== undefined) firefoxEnv[key] = value;
if (process.platform === "darwin") firefoxEnv.CFFIXED_USER_HOME = mkdtempSync(join(tmpdir(), "budget-firefox-app-data-"));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://127.0.0.1:3100", actionTimeout: 15_000, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", testMatch: ["shared-date-picker.spec.ts", "auth-multitab.spec.ts"], use: { ...devices["Desktop Firefox"], timezoneId: "America/New_York", launchOptions: { env: firefoxEnv } } },
    { name: "webkit", testMatch: ["shared-date-picker.spec.ts", "auth-multitab.spec.ts"], use: { ...devices["Desktop Safari"], timezoneId: "America/Los_Angeles" } },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
