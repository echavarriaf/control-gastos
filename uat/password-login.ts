import { lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Page } from "@playwright/test";
import { build } from "esbuild";
import type { FirebaseOptions } from "firebase/app";
import { keyFingerprint, origin, project } from "./identity";
import { localDir } from "./local-state";

interface Credentials {
  uid: string;
  email: string;
  password: string;
  firebase: FirebaseOptions;
}

export async function signInAutomation(page: Page, hash: string, expectedUid?: string) {
  const credentialPath = resolve(localDir, "automation-credentials.json");
  const stat = lstatSync(credentialPath);
  if (!stat.isFile() || (stat.mode & 0o777) !== 0o600) throw new Error("Credencial local sin protección 0600.");
  const config = JSON.parse(readFileSync(credentialPath, "utf8")) as Credentials;
  if (config.firebase.projectId !== project || config.firebase.authDomain !== new URL(origin).host
    || keyFingerprint(config.firebase.apiKey ?? "") !== hash || !/^uat-automation-[a-f0-9]{20}$/.test(config.uid)
    || (expectedUid && expectedUid !== config.uid)) throw new Error("Configuración o UID fuera del alcance de staging.");

  // The HTML and SDK bundle are fulfilled in this browser context. No request reaches Vercel here.
  const sdk = await build({
    stdin: { contents: `
      import { initializeApp } from "firebase/app";
      import { initializeAuth, browserLocalPersistence, signInWithEmailAndPassword } from "firebase/auth";
      globalThis.signInForUat = async (configuration, email, password) => {
        const auth = initializeAuth(initializeApp(configuration), { persistence: browserLocalPersistence });
        const result = await signInWithEmailAndPassword(auth, email, password);
        const token = await result.user.getIdTokenResult();
        return { uid: result.user.uid, provider: token.signInProvider };
      };
    `, resolveDir: process.cwd() },
    bundle: true, write: false, platform: "browser", logLevel: "silent",
  });
  const bootstrap = origin + "/__uat_local_bootstrap";
  const asset = bootstrap + "/sdk.js";
  await page.route(bootstrap, route => route.fulfill({ contentType: "text/html",
    body: '<!doctype html><title>UAT local</title><script src="/__uat_local_bootstrap/sdk.js"></script>' }));
  await page.route(asset, route => route.fulfill({ contentType: "application/javascript", body: sdk.outputFiles[0].text }));
  await page.goto(bootstrap);
  const signedIn = await page.evaluate(async ({ firebase, email, password }) => {
    const bootstrap = globalThis as typeof globalThis & {
      signInForUat: (options: FirebaseOptions, email: string, password: string) => Promise<{ uid: string; provider: string }>;
    };
    try { return await bootstrap.signInForUat(firebase, email, password); }
    catch { throw new Error("El SDK de Firebase rechazó la autenticación de la cuenta dedicada."); }
  }, config);
  if (signedIn.uid !== config.uid || signedIn.provider !== "password") throw new Error("La sesión no corresponde al usuario y proveedor autorizados.");
  await page.unroute(bootstrap);
  await page.unroute(asset);
  return signedIn.uid;
}
