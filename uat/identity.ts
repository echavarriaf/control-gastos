import { createHash } from "node:crypto";

export const origin = "https://presupuesto-staging.vercel.app";
export const project = "presupuesto-staging";
export const database = `projects/${project}/databases/(default)`;
export const firestore = "https://firestore.googleapis.com";
export const documents = `${firestore}/v1/${database}/documents`;
export const restFirestorePath = new URL(documents).pathname;
const prodProject = "control-gastos-f89e4";
export const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
export const stageNotice = "Staging · Solo datos de prueba";

export type Mode = "read" | "login" | "password" | "write";

export function stageVersion(value: unknown) {
  if (!value || typeof value !== "object" || !("environment" in value) || value.environment !== "staging"
    || !("auditContract" in value) || value.auditContract !== 1) return null;
  const commit = "commit" in value && typeof value.commit === "string" && /^[0-9a-f]{7,40}$/.test(value.commit)
    ? value.commit : null;
  return { environment: "staging", auditContract: 1, commit } as const;
}

export function tokenUid(token: string) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[2]) return null;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims.aud === project && claims.iss === `https://securetoken.google.com/${project}`
      && typeof claims.sub === "string" && uidPattern.test(claims.sub) ? claims.sub as string : null;
  } catch {
    return null;
  }
}

export function keyFingerprint(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export function stagingRequestAllowed(url: URL, method: string, mode: Mode, fingerprint: string, authorization?: string) {
  if (url.protocol !== "https:" || url.username || url.password || url.href.toLowerCase().includes(prodProject)) return false;
  const path = url.pathname;
  const read = method === "GET" || method === "HEAD";
  if (["apiKey", "key", "database"].some(param => url.searchParams.getAll(param).length > 1)) return false;
  const allowedKey = (key: string | null) => !!key && /^[a-f0-9]{64}$/.test(fingerprint) && keyFingerprint(key) === fingerprint;
  const allowedToken = !authorization || (authorization.startsWith("Bearer ") && !!tokenUid(authorization.slice(7)));
  if (!allowedToken) return false;

  if (url.origin === origin) {
    if (path.startsWith("/__/auth/")) {
      return read && (!url.searchParams.has("apiKey") || allowedKey(url.searchParams.get("apiKey")));
    }
    if (read) return (mode === "write" && path === "/api/account/expense") || !path.startsWith("/api/") || [
      "/api/version", "/api/reports/carry-over", "/api/cards/installments", "/api/movements/trash",
    ].includes(path);
    return mode === "write" && ((path === "/api/account/expense" && ["PUT", "POST"].includes(method))
      || (path === "/api/cards/installments" && method === "PUT"));
  }
  if (url.origin === firestore) {
    if (path === `${restFirestorePath}:batchGet`) return ["POST", "OPTIONS"].includes(method);
    if (path === `${restFirestorePath}:commit`) return mode === "write" && ["POST", "OPTIONS"].includes(method);
    if (url.searchParams.get("database") !== database) return false;
    if (path === "/google.firestore.v1.Firestore/Listen/channel") return ["GET", "POST"].includes(method);
    return path === "/google.firestore.v1.Firestore/Write/channel" && mode === "write" && ["GET", "POST"].includes(method);
  }
  if (url.origin === "https://securetoken.googleapis.com") {
    return method === "POST" && path === "/v1/token" && allowedKey(url.searchParams.get("key"));
  }
  if (url.origin === "https://identitytoolkit.googleapis.com") {
    return allowedKey(url.searchParams.get("key")) && ((method === "POST" && path === "/v1/accounts:lookup")
      || (mode === "password" && method === "POST" && path === "/v1/accounts:signInWithPassword")
      || (mode === "login" && ((method === "GET" && path === "/v1/projects")
        || (method === "POST" && ["/v1/accounts:signInWithIdp", "/v1/accounts:createAuthUri"].includes(path)))));
  }
  // Firebase Hosting's popup helper uses these legacy calls before handing off to Google.
  if (url.origin === "https://www.googleapis.com") {
    return mode === "login" && allowedKey(url.searchParams.get("key"))
      && ((method === "GET" && path === "/identitytoolkit/v3/relyingparty/getProjectConfig")
        || (method === "POST" && path === "/identitytoolkit/v3/relyingparty/createAuthUri"));
  }
  if (mode === "login") {
    return ["https://accounts.google.com", "https://www.gstatic.com", "https://ssl.gstatic.com",
      "https://apis.google.com", "https://presupuesto-staging.firebaseapp.com"].includes(url.origin);
  }
  return false;
}

const fixtureCollections = new Set(["tarjetasCredito", "gastos", "pagosTarjeta", "ingresos",
  "metasAhorro", "compromisosFijos", "pagosFijos"]);
const starterCategories = new Set(["supermercado", "gas", "otro"]);
type FixtureWrite = {
  verify?: string; delete?: string; update?: { name?: string; fields?: { esSistema?: { booleanValue?: boolean } } };
  transform?: { document?: string }; currentDocument?: { exists?: boolean };
};

export function scopedFixtureMutations(body: string, webChannel: boolean, uid: string, existing: ReadonlySet<string>) {
  const prefix = `${database}/documents/users/${uid}/`;
  try {
    const frames = webChannel
      ? [...new URLSearchParams(body)].filter(([key]) => /^req\d+___data__$/.test(key)).map(([, value]) => JSON.parse(value))
      : [JSON.parse(body)];
    if (!frames.length) return webChannel && new URLSearchParams(body).get("count") === "0";
    return frames.every(frame => {
      if (!frame.writes) return webChannel && frame.database === database;
      if (!Array.isArray(frame.writes)) return false;
      const mutations: FixtureWrite[] = frame.writes;
      const createsStarterCategory = (write: FixtureWrite, id: string) => /^uat-automation-[a-f0-9]{20}$/.test(uid)
        && starterCategories.has(id) && write.update?.name === `${prefix}categoriasTarjeta/${id}`
        && write.currentDocument?.exists === false && write.update.fields?.esSistema?.booleanValue === true;
      return mutations.every(write => {
        if (write.verify) return write.verify.startsWith(prefix) && !write.update && !write.delete && !write.transform;
        const name = write.update?.name ?? write.transform?.document;
        if (write.delete || !name?.startsWith(prefix) || existing.has(name)) return false;
        const parts = name.slice(prefix.length).split("/");
        if (!parts.every(part => uidPattern.test(part))) return false;
        if (parts[0] === "categoriasTarjeta" && parts.length === 2) {
          return createsStarterCategory(write, parts[1]);
        }
        if (parts.length === 2) return fixtureCollections.has(parts[0]) || parts[0] === "historialCambios";
        return parts.length === 4 && parts[0] === "auditoriaFinanciera"
          && parts[2] === "documentos" && (fixtureCollections.has(parts[1])
            || (parts[1] === "categoriasTarjeta" && mutations.some(candidate => createsStarterCategory(candidate, parts[3]))));
      });
    });
  } catch { return false; }
}
