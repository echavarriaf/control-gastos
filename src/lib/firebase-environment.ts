import { createHash } from "node:crypto";
import { stagingPasswordUid } from "./auth/staging-password-config";

// Denylist for isolation. It is never used as a routing or SDK default.
const PRODUCTION_PROJECT = "control-gastos-f89e4";
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const UID = /^[a-zA-Z0-9_-]{1,128}$/;

export const hashPublicApiKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function resolverEntornoFirebase(env: Record<string, string | undefined>) {
  const mode = env.NEXT_PUBLIC_APP_ENV ?? "production";
  if (mode !== "production" && mode !== "staging") throw new Error("NEXT_PUBLIC_APP_ENV no reconocido.");
  const staging = mode === "staging";
  if ((staging || env.APP_ENV) && env.APP_ENV !== mode) throw new Error("APP_ENV y NEXT_PUBLIC_APP_ENV no coinciden.");
  if (env.VERCEL_ENV === "preview" && !staging) throw new Error("Vercel Preview requiere configuración explícita de staging.");

  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const admin = env.FIREBASE_ADMIN_PROJECT_ID;
  const passwordUat = env.NEXT_PUBLIC_STAGING_UAT_PASSWORD;
  const passwordUid = env.NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID;
  const passwordConfigured = (passwordUat && passwordUat !== "false") || passwordUid;
  if (passwordConfigured && (!staging || !stagingPasswordUid({
    enabled: passwordUat, mode, project: projectId, origin: env.NEXT_PUBLIC_APP_URL, uid: passwordUid,
  }))) {
    throw new Error("El inicio de aceptación Email/Password requiere el proyecto, el dominio y el UID dedicados de staging.");
  }
  if (!projectId || !PROJECT_ID.test(projectId)) throw new Error("Proyecto Firebase Client inválido.");
  if (admin && admin !== projectId) throw new Error("Los proyectos Firebase Client y Admin no coinciden.");

  const manualPush = env.NEXT_PUBLIC_STAGING_MANUAL_PUSH === "true";
  if (!staging && (manualPush || env.STAGING_FIREBASE_PROJECT_ID)) throw new Error("Configuración staging en otro entorno.");

  if (staging) {
    if (projectId === PRODUCTION_PROJECT || admin !== projectId || env.STAGING_FIREBASE_PROJECT_ID !== projectId) {
      throw new Error("Staging requiere un proyecto Firebase propio y coincidente.");
    }
    if (env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" || env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST) {
      throw new Error("Staging OAuth requiere credenciales Firebase del proyecto aislado.");
    }
    if (!env.FIREBASE_ADMIN_CLIENT_EMAIL?.endsWith(`@${projectId}.iam.gserviceaccount.com`) || !env.FIREBASE_ADMIN_PRIVATE_KEY?.trim()) {
      throw new Error("Staging requiere una cuenta de servicio del proyecto aislado.");
    }
    const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
    const sender = env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
    if (!apiKey || hashPublicApiKey(apiKey) !== env.STAGING_FIREBASE_WEB_API_KEY_SHA256 ||
      !sender || !/^\d+$/.test(sender) || !env.NEXT_PUBLIC_FIREBASE_APP_ID?.startsWith(`1:${sender}:web:`)) {
      throw new Error("La aplicación web Firebase no coincide con la configuración de staging verificada.");
    }
    const host = env.STAGING_APP_HOST ?? "";
    if (!/^[a-z0-9][a-z0-9-]*\.vercel\.app$/.test(host) ||
      env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN !== host || env.NEXT_PUBLIC_APP_URL !== `https://${host}`) {
      throw new Error("Staging requiere el mismo host HTTPS para la aplicación y OAuth.");
    }
    if (env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) {
      throw new Error("Staging Spark no usa un bucket de Storage.");
    }
    if (env.CRON_SECRET) throw new Error("Staging no admite la configuración de cron.");
    if (manualPush && (!UID.test(env.STAGING_PUSH_TEST_UID ?? "") ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(env.STAGING_PUSH_TEST_INSTALLATION_ID ?? "") ||
      (env.STAGING_PUSH_TEST_SECRET?.length ?? 0) < 32 || !env.NEXT_PUBLIC_FIREBASE_VAPID_KEY)) {
      throw new Error("Las pruebas push requieren VAPID, UID, instalación y secreto exclusivos de staging.");
    }
  }

  return { staging, projectId, manualPush: staging && manualPush };
}
