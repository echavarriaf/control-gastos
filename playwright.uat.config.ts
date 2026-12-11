import { defineConfig, devices } from "@playwright/test";
import { privateDirectory } from "./uat/local-state";

privateDirectory();

const interactive = process.env.UAT_MODE === "login";
const password = process.env.UAT_MODE === "password";
const write = process.env.UAT_MODE === "write";
const transition = process.env.UAT_MODE === "transition";
const rollout = process.env.UAT_MODE === "client-rollout";

export default defineConfig({
  testDir: "./uat",
  testMatch: password ? "password.spec.ts" : interactive ? "login.spec.ts" : write ? "write.spec.ts" : transition || rollout ? "transition.spec.ts" : "read.spec.ts",
  grep: rollout ? /cliente auténtico/ : transition ? /límite auditado|escritura legacy representativa/ : undefined,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: interactive ? 650_000 : 90_000,
  expect: { timeout: 12_000 },
  reporter: [["./uat/report.ts"]],
  outputDir: ".uat-local/artifacts",
  use: {
    timezoneId: "America/New_York",
    headless: !interactive,
    actionTimeout: 12_000,
    serviceWorkers: "block",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: transition || rollout ? [{ name: "Firebase Client SDK" }] : interactive || password || write ? [{ name: "Chromium", use: devices["Desktop Chrome"] }] : [
    { name: "Chromium", use: devices["Desktop Chrome"] },
    { name: "Firefox", use: devices["Desktop Firefox"] },
    { name: "WebKit", use: devices["Desktop Safari"] },
    { name: "WebKit móvil simulado", use: devices["iPhone 13"] },
  ],
});
