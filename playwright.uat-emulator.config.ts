import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
import { localEmulator } from "./uat/emulator";
import { privateDirectory } from "./uat/local-state";

if (!localEmulator) throw new Error("Usa npm run test:uat:emulator.");
privateDirectory();

export default defineConfig({
  ...base,
  testDir: "./uat",
  testMatch: "write.spec.ts",
  projects: base.projects?.filter(project => project.name === "chromium"),
  timeout: 100_000,
  reporter: [["./uat/report.ts"]],
  outputDir: ".uat-local/emulator-artifacts",
});
