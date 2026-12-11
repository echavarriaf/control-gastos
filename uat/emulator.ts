// The emulator is a separate test environment. There is no remote URL override.
export const localEmulator = process.env.UAT_EMULATOR === "1"
  && process.env.FIREBASE_ADMIN_PROJECT_ID === "demo-presupuesto-e2e"
  && process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8085"
  && process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099";
export const localApp = "http://127.0.0.1:3100";
export const localDocuments = "http://127.0.0.1:8085/v1/projects/demo-presupuesto-e2e/databases/(default)/documents";
