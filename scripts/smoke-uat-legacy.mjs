import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";

const project = "presupuesto-staging";
const host = "presupuesto-staging.vercel.app";
const root = realpathSync(resolve(process.argv[2] ?? "."));
if (!root.startsWith(resolve(".uat-local", "legacy-6dab6c7-"))) {
  throw new Error("Selecciona el artefacto legacy generado dentro de .uat-local.");
}
const key = "synthetic-local-build-only";
const env = {
  PATH: process.env.PATH,
  APP_ENV: "staging", NEXT_PUBLIC_APP_ENV: "staging", STAGING_FIREBASE_PROJECT_ID: project,
  STAGING_APP_HOST: host, NEXT_PUBLIC_APP_URL: `https://${host}`, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: host,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project, FIREBASE_ADMIN_PROJECT_ID: project,
  FIREBASE_ADMIN_CLIENT_EMAIL: `inert@${project}.iam.gserviceaccount.com`,
  FIREBASE_ADMIN_PRIVATE_KEY: "inert-local-build-placeholder",
  NEXT_PUBLIC_FIREBASE_API_KEY: key, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456789",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:local",
  STAGING_FIREBASE_WEB_API_KEY_SHA256: createHash("sha256").update(key).digest("hex"),
  NEXT_PUBLIC_STAGING_MANUAL_PUSH: "false", NEXT_TELEMETRY_DISABLED: "1",
};
if (readdirSync(root).some(name => /^\.env(?!\.example$)/.test(name))) {
  throw new Error("El artefacto de smoke no admite archivos de entorno.");
}
const result = spawnSync("npm", ["run", "build"], { cwd: root, env, stdio: "inherit" });
if (result.status !== 0) process.exit(result.status ?? 1);

const dist = join(root, ".next");
const routes = JSON.parse(readFileSync(join(dist, "routes-manifest.json"), "utf8"));
const rewrites = Object.values(routes.rewrites).flat();
if (rewrites.length !== 1 || rewrites[0].source !== "/__/auth/:path*" ||
  rewrites[0].destination !== `https://${project}.firebaseapp.com/__/auth/:path*`) {
  throw new Error("El manifiesto OAuth no apunta exclusivamente a staging.");
}
const chunks = join(dist, "static", "chunks");
const client = readdirSync(chunks, { recursive: true }).filter(path => path.endsWith(".js"))
  .map(path => readFileSync(join(chunks, path), "utf8"));
if (!client.some(source => source.includes(project) && source.includes(host))
  || client.some(source => /control-gastos-f89e4|\/api\/push\/evaluate|\/firebase-messaging-sw\.js/.test(source))) {
  throw new Error("El bundle cliente contiene un destino o flujo de producción.");
}
const vercel = JSON.parse(readFileSync(join(root, "vercel.staging.json"), "utf8"));
if (vercel.crons || existsSync(join(root, "vercel.json")) || existsSync(join(root, "public/firebase-messaging-sw.js"))) {
  throw new Error("El artefacto contiene un cron, worker o configuración Vercel heredados.");
}
console.log("Build legacy sintetizado y verificado: OAuth de staging, sin push, cron ni credenciales reales.");
