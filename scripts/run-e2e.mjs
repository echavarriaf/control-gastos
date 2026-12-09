import { spawn } from "node:child_process";

// Fixed demo endpoints and synthetic values override local .env files. No credentials needed.
const env = { ...process.env,
  APP_ENV: "production",
  NEXT_PUBLIC_APP_ENV: "production",
  NEXT_PUBLIC_STAGING_MANUAL_PUSH: "false",
  STAGING_FIREBASE_PROJECT_ID: "",
  VERCEL_ENV: "",
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-presupuesto-e2e.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-presupuesto-e2e",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-presupuesto-e2e.appspot.com",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456789",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:e2e",
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: "",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3100",
  FIREBASE_ADMIN_PROJECT_ID: "demo-presupuesto-e2e",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8085",
  FIREBASE_ADMIN_CLIENT_EMAIL: "",
  FIREBASE_ADMIN_PRIVATE_KEY: "",
  GOOGLE_APPLICATION_CREDENTIALS: "",
  CRON_SECRET: "",
};
// Forward focused Playwright arguments with shell-safe quoting; no arguments still runs the full configured suite.
const quote = value => "'" + value.replaceAll("'", "'\"'\"'") + "'";
const command = "playwright test" + process.argv.slice(2).map(value => " " + quote(value)).join("");
const child = spawn("node_modules/.bin/firebase", ["emulators:exec", "--config", "firebase.e2e.json",
  "--project", "demo-presupuesto-e2e", "--only", "auth,firestore", command], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", error => { console.error(error.message); process.exitCode = 1; });
child.on("exit", code => { process.exitCode = code ?? 1; });
