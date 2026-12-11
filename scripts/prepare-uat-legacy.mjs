import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = "6dab6c7618cd1f7013985e8aafddc2cce11608bc";
const isolation = "ae0b371f78b13798359ffad6a0c189cc6386f115";
mkdirSync(".uat-local", { recursive: true, mode: 0o700 });
const root = mkdtempSync(join(process.cwd(), ".uat-local", `legacy-${source.slice(0, 7)}-`));
const git = (...args) => execFileSync("git", args, { maxBuffer: 32 * 1024 * 1024 });
const output = path => join(root, path);
const read = path => readFileSync(output(path), "utf8");
const write = (path, text) => writeFileSync(output(path), text);
function replace(path, pattern, text) {
  const original = read(path);
  if (!pattern.test(original)) throw new Error(`La base legacy no coincide en ${path}.`);
  write(path, original.replace(pattern, text));
}

// Rebuild in an empty directory, preserving any earlier build and never copying .env files.
const unpack = spawnSync("tar", ["-xf", "-", "-C", root], { input: git("archive", source) });
if (unpack.status !== 0) throw new Error("No se pudo extraer el cliente legacy.");

// Only the isolated artifact loses the production deployment configuration and push entry points.
for (const path of ["vercel.json", "public/firebase-messaging-sw.js", "src/app/api/cron/push-evaluate",
  "src/app/api/push/evaluate", "src/app/api/push/test", "src/lib/firebase-messaging.ts"]) {
  rmSync(output(path), { recursive: true });
}
write("vercel.staging.json", JSON.stringify({ framework: "nextjs", buildCommand: "npm run build" }, null, 2) + "\n");
write(".vercelignore", "node_modules/\n.next/\n.env*\n.uat-local/\n");
write("src/lib/firebase-environment.ts", git("show", `${isolation}:src/lib/firebase-environment.ts`));
write("src/lib/legacy-isolation.ts", `import { resolverEntornoFirebase } from "./firebase-environment";

export function verifyLegacyStage() {
  const env = process.env;
  const configuration = resolverEntornoFirebase(env);
  if (!configuration.staging || configuration.projectId !== "presupuesto-staging"
    || env.STAGING_APP_HOST !== "presupuesto-staging.vercel.app"
    || configuration.manualPush || env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || env.STAGING_PUSH_TEST_SECRET
    || env.GOOGLE_APPLICATION_CREDENTIALS || env.FIREBASE_CONFIG) {
    throw new Error("El cliente legacy solo admite Firebase y OAuth de staging, con push deshabilitado.");
  }
  return configuration.projectId;
}
`);
write("next.config.ts", `import type { NextConfig } from "next";
import { verifyLegacyStage } from "./src/lib/legacy-isolation";

const project = verifyLegacyStage();
const config: NextConfig = {
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [{ source: "/__/auth/:path*", destination: \`https://\${project}.firebaseapp.com/__/auth/:path*\` }];
  },
};
export default config;
`);
replace("src/lib/firebase-admin.ts", /"server-only";/, '"server-only";\n\nimport { verifyLegacyStage } from "./legacy-isolation";');
replace("src/lib/firebase-admin.ts", /export function getFirebaseAdminApp\(\): App \{/, "$&\n  verifyLegacyStage();");
replace("src/app/layout.tsx", /<body className="min-h-full flex flex-col">\{children\}<\/body>/,
  '<body className="min-h-full flex flex-col"><div role="status">Staging · Solo datos de prueba</div>{children}</body>');
replace("src/hooks/useBudgetData.ts", /import \{ auth \} from "@\/lib\/firebase";\n/, "");
replace("src/hooks/useBudgetData.ts", /interface RespuestaEvaluacionPush \{[^}]*\}\n\n/, "");
replace("src/hooks/useBudgetData.ts", /\/\*\*\n \* Solicita al servidor que recalcule las alertas push\.[\s\S]*?(?=export function useBudgetData)/,
  "async function evaluarAlertasPush(): Promise<void> {}\n\n");

const pushHook = "src/hooks/usePushNotifications.ts";
replace(pushHook, /import \{\n  serverTimestamp,[\s\S]*?(?=export type EstadoPush)/,
  'type EstadoPermisoPush = "default" | "granted" | "denied" | "no_soportado";\n\n');
replace(pushHook, /\/\*\*\n \* Administra el registro push del dispositivo\.[\s\S]*$/, `export function usePushNotifications(): UsePushNotificationsResult {
  return {
    estado: "no_soportado",
    permiso: "no_soportado",
    installationId: null,
    requiereInstalacionIOS: false,
    error: null,
    ultimoMensaje: null,
    activarPush: async () => false,
    desactivarPush: async () => false,
    limpiarError: () => {},
    limpiarUltimoMensaje: () => {},
  };
}
`);
mkdirSync(output("src/app/api/version"), { recursive: true });
write("src/app/api/version/route.ts", `import { verifyLegacyStage } from "@/lib/legacy-isolation";
export const dynamic = "force-dynamic";
export function GET() {
  const firebaseProject = verifyLegacyStage();
  return Response.json({ environment: "staging", firebaseProject, auditContract: 0, commit: "${source}" }, {
    headers: { "Cache-Control": "no-store" },
  });
}
`);
for (const path of ["src/lib/history/client-writes.ts", "src/lib/history/types.ts"]) {
  if (!readFileSync(output(path)).equals(git("show", `${source}:${path}`))) {
    throw new Error(`Se alteró el protocolo legacy en ${path}.`);
  }
}
console.log(`Cliente legacy ${source} preparado en ${root}`);
