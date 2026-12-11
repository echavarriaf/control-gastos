import { readFileSync } from "node:fs";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { database, documents, firestore, origin, project, restFirestorePath, scopedFixtureMutations, stageNotice, stageVersion,
  stagingRequestAllowed, tokenUid, uidPattern, type Mode } from "./identity";
import { loadState } from "./local-state";
import { localApp, localDocuments, localEmulator } from "./emulator";
import { signInAutomation } from "./password-login";

export function blocked(info: TestInfo, reason: string): never {
  info.annotations.push({ type: "blocked", description: reason });
  test.skip(true, reason);
  throw new Error("Caso bloqueado.");
}

export function checkpoint(info: TestInfo, description: string) {
  info.annotations.push({ type: "checkpoint", description });
}

export function fingerprint(info: TestInfo) {
  const value = process.env.UAT_FIREBASE_WEB_API_KEY_SHA256 ?? "";
  if (!/^[a-f0-9]{64}$/.test(value)) blocked(info, "Falta la huella verificada de la clave web de Firebase Staging.");
  return value;
}

export async function getVersion(info: TestInfo) {
  const url = `${origin}/api/version`;
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (!response.ok || response.url !== url) throw new Error("No se pudo verificar el endpoint de versión canónico.");
  const version = stageVersion(await response.json());
  if (!version) throw new Error("Marcador de staging o contrato de auditoría incorrecto.");
  info.annotations.push({ type: "version", description: version.commit ?? "SHA sin publicar · auditoría v1" });
  checkpoint(info, "Endpoint canónico, entorno Staging y contrato v1 verificados.");
}

export async function isolatedBrowser(browser: Browser, info: TestInfo, mode: Mode, authenticated = true) {
  const hash = authenticated || mode === "login" ? fingerprint(info) : "";
  await getVersion(info);
  const automation = authenticated && (mode === "write" || mode === "read") && process.env.UAT_AUTOMATION_PASSWORD === "1";
  const expectedUid = mode === "read" ? process.env.UAT_READ_UID : process.env.UAT_WRITE_UID;
  let saved: ReturnType<typeof loadState> | undefined;
  if ((mode === "read" || mode === "write") && authenticated && !automation) {
    try { saved = loadState(hash); } catch { blocked(info, "Inicia sesión manualmente y guarda un estado local válido de staging."); }
  }
  if (mode === "write" && (!uidPattern.test(expectedUid ?? "") || (!automation && expectedUid !== saved?.uid))) {
    blocked(info, "Falta el UID exacto de la cuenta sintética autorizada para esta ejecución con escrituras.");
  }
  const existingFile = process.env.UAT_EXISTING_DOCS_FILE;
  let existing: Set<string> | undefined;
  if (automation && !/^uat-automation-[a-f0-9]{20}$/.test(expectedUid ?? "")) {
    blocked(info, "Falta el UID dedicado de staging.");
  }
  if (automation && mode === "write" && !existingFile) blocked(info, "La cuenta de automatización requiere el inventario de staging.");
  if (mode === "write" && existingFile) {
    try {
      const inventory = JSON.parse(readFileSync(existingFile, "utf8"));
      const keys = Object.keys(inventory);
      if ((!automation && !keys.length) || !keys.every(name => name.startsWith(`${database}/documents/users/${expectedUid}/`))) {
        throw new Error("Inventario de otro ámbito.");
      }
      existing = new Set(keys);
    } catch { blocked(info, "Falta un inventario válido de los documentos preexistentes del UID autorizado."); }
  }
  const context = await browser.newContext({
    ...info.project.use, storageState: saved?.state, serviceWorkers: "block", acceptDownloads: true,
  });
  let writes = false;
  let initialAccountArmed = false;
  let signingIn = automation;
  let verifiedStage = false;
  let uid = automation ? expectedUid : saved?.uid;
  let token: string | undefined;
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const auth = (await request.allHeaders()).authorization;
    const method = request.method();
    if (mode === "write" && url.origin === origin && url.pathname === "/api/account/expense" && method !== "GET") {
      if (automation) {
        const input = request.postDataJSON();
        if (!initialAccountArmed || method !== "PUT" || !auth || !uid || tokenUid(auth.slice(7)) !== uid
          || input?.saldoInicial !== 1000 || !input?.nombre?.startsWith(`UAT ${process.env.UAT_RUN_ID} `)) return route.abort();
        initialAccountArmed = false;
      } else if (existing || !uid || uid !== process.env.UAT_CLEAN_UID) return route.abort();
    }
    const networkMode = writes ? "write" : signingIn ? "password" : mode === "write" ? "read" : mode;
    if (!stagingRequestAllowed(url, method, networkMode, hash, auth)
      || (auth && uid && tokenUid(auth.slice(7)) !== uid)) return route.abort();
    if (existing && uid && method === "POST" && url.origin === firestore
      && [`${restFirestorePath}:commit`, "/google.firestore.v1.Firestore/Write/channel"].includes(url.pathname)
      && !scopedFixtureMutations(request.postData() ?? "", url.pathname.endsWith("/channel"), uid, existing)) {
      checkpoint(info, "Se bloqueó una escritura Firestore que no cumplió el alcance de fixtures nuevas.");
      return route.abort();
    }
    if (existing && uid && method === "PUT" && url.pathname === "/api/cards/installments") {
      const body = request.postDataJSON();
      const run = process.env.UAT_RUN_ID;
      const root = `${database}/documents/users/${uid}`;
      if (!run || typeof body?.id !== "string" || !body.id.startsWith(`UAT-${run}-`)
        || !uidPattern.test(body.datos?.tarjetaId ?? "")
        || existing.has(`${root}/planesCuotas/${body.id}`) || existing.has(`${root}/tarjetasCredito/${body.datos.tarjetaId}`)) {
        checkpoint(info, "Se bloqueó una escritura de financiamiento fuera del alcance de la corrida.");
        return route.abort();
      }
    }
    // Resolve the document and application APIs without following redirects.
    if (url.origin === origin && (request.isNavigationRequest() || url.pathname.startsWith("/api/"))) {
      try {
        const response = await route.fetch({ maxRedirects: 0, maxRetries: 0, timeout: 12_000 });
        if (response.status() >= 300 && response.status() < 400) return await route.abort();
        if (url.pathname === "/api/cards/installments" && request.method() === "GET" && response.ok() && auth) {
          token = auth.slice(7);
          uid ??= tokenUid(token) ?? undefined;
        }
        return await route.fulfill({ response });
      } catch {
        // A navigation or context shutdown can cancel a pending routed request.
        // A live page still gets a network error so its acceptance assertion can fail.
        await route.abort().catch(() => {});
        return;
      }
    }
    if (url.origin === firestore && url.searchParams.get("database") === database) {
      let payload: string;
      try { payload = decodeURIComponent((request.postData() ?? "").replaceAll("+", " ")); }
      catch { return route.abort(); }
      if ([...payload.matchAll(/projects\/([^/]+)\/databases\//g)].some(match => match[1] !== project)) return route.abort();
      const embeddedAuth = payload.match(/Authorization:\s*Bearer\s+([\w.-]+)/i)?.[1];
      if (embeddedAuth && (!tokenUid(embeddedAuth) || (uid && tokenUid(embeddedAuth) !== uid))) return route.abort();
      verifiedStage = true;
    }
    return route.continue();
  });
  const page = await context.newPage();
  info.annotations.push({ type: "browser", description: browser.version() });

  async function open() {
    if (signingIn) {
      await signInAutomation(page, hash, expectedUid);
      signingIn = false;
    }
    const response = await page.goto(origin, { waitUntil: "domcontentloaded" });
    if (!response?.ok() || new URL(page.url()).origin !== origin) throw new Error("Página fuera del staging canónico.");
    await expect(page.getByText(stageNotice, { exact: true })).toBeVisible();
    checkpoint(info, "Franja de staging visible.");
  }

  async function verifySession() {
    await expect(dashboard(page)).toBeVisible();
    // The installments read endpoint verifies the Firebase ID token and the active grant server-side.
    // If the cards view is already open, a reload first returns to the dashboard navigation.
    await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
    await expect.poll(() => verifiedStage && !!uid && !!token && tokenUid(token) === uid).toBe(true);
    checkpoint(info, "SDK y API protegida confirmaron una sesión autorizada de Firebase Staging.");
    return { uid: uid!, token: token! };
  }
  return { context, page, open, verifySession, enableWrites: () => {
    if (mode !== "write" || !verifiedStage || !token || tokenUid(token) !== uid || uid !== process.env.UAT_WRITE_UID) {
      throw new Error("No se habilitaron escrituras: no se pudo verificar la sesión autorizada de staging.");
    }
    writes = true;
  }, authorizeInitialAccount: async () => {
    if (!automation || !writes || !token || !uid || !info.title.startsWith("UAT-INITIAL ")
      || uid !== expectedUid || process.env.UAT_CLEAN_UID !== uid
      || existing?.has(`${database}/documents/users/${uid}/cuentas/cuenta-gastos`)) {
      throw new Error("La configuración inicial de cuenta no está autorizada.");
    }
    const response = await fetch(origin + "/api/account/expense", {
      headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok || (await response.json()).cuenta !== null) throw new Error("La cuenta ya existe o no se pudo verificar su ausencia.");
    initialAccountArmed = true;
  } };
}

export function dashboard(page: Page) {
  return page.getByRole("tab", { name: "Comida y Gas", exact: true });
}

export async function openCardAdmin(page: Page) {
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  const manage = page.getByRole("button", { name: "Administrar", exact: true });
  const add = page.getByRole("button", { name: "Agregar tarjeta", exact: true });
  await manage.or(add).first().click();
  return page.getByRole("dialog");
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Abrir menú de usuario" }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
}

export async function failureArtifact(page: Page, info: TestInfo) {
  if (page.isClosed() || !page.url().startsWith(`${localEmulator ? localApp : origin}/`)) return;
  // Mask text, user content and form values; retain geometry without raw Playwright network/storage traces.
  const file = info.outputPath("estructura.png");
  try {
    await page.screenshot({ path: file, timeout: 4_000, caret: "hide",
      mask: [page.locator("input, textarea, select, iframe, svg, canvas, img, video, [style]")],
      style: "* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; background-image: none !important; }" });
    info.annotations.push({ type: "screenshot", description: file });
  } catch { /* The report still contains a sanitized step trace. */ }
}

export async function readFirestore(uid: string, token: string, ...segments: string[]) {
  if ((!localEmulator && tokenUid(token) !== uid) || !uidPattern.test(uid) || !segments.every(part => uidPattern.test(part))) throw new Error("Lectura fuera del UID de staging.");
  const response = await fetch(`${localEmulator ? localDocuments : documents}/users/${uid}/${segments.join("/")}`, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`La lectura independiente de Firestore devolvió HTTP ${response.status}.`);
  return response.json();
}

export async function findFixture(uid: string, token: string, collection: string, field: string, label: string) {
  if ((!localEmulator && tokenUid(token) !== uid) || !uidPattern.test(uid) || !uidPattern.test(collection) || !uidPattern.test(field)) throw new Error("Consulta fuera del UID de staging.");
  const response = await fetch(`${localEmulator ? localDocuments : documents}/users/${uid}:runQuery`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], limit: 2,
      where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: label } } } } }),
    redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`La consulta de la fixture devolvió HTTP ${response.status} en ${project}.`);
  const rows = await response.json() as { document?: { name: string; fields: Record<string, unknown> } }[];
  const docs = rows.flatMap(row => row.document ? [row.document] : []);
  if (docs.length > 1) throw new Error("Se detectó una fixture duplicada.");
  return docs[0] ?? null;
}
