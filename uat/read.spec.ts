import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { blocked, checkpoint, dashboard, failureArtifact, isolatedBrowser, openCardAdmin, readFirestore, signOut } from "./browser";
import { database, documents, origin, tokenUid, uidPattern } from "./identity";

test("UAT-01 acceso anónimo, reglas y automatizaciones", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read", false);
  try {
    await session.open();
    await expect(session.page.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
    const responses = await Promise.all([
      ...["/api/reports/carry-over", "/api/cards/installments", "/api/account/expense", "/api/admin/access-requests",
        "/api/cron/push-evaluate", "/api/push/test", "/api/push/evaluate"].map(path =>
        fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(12_000) })),
      fetch(`${documents}/users/uat-no-public-access/gastos/probe`, { redirect: "error", signal: AbortSignal.timeout(12_000) }),
    ]);
    expect(responses.map(response => response.status)).toEqual([401, 401, 401, 403, 404, 405, 405, 403]);
    checkpoint(info, "APIs protegidas rechazaron el acceso; lectura anónima en Firebase rechazada.");
  } catch (error) { await failureArtifact(session.page, info); throw error; }
  finally { await session.context.close(); }
});

for (const [id, renew] of [["UAT-02", false], ["UAT-03", true]] as const) {
  test(`${id} sesión persistente y borrador`, async ({ browser }, info) => {
    const session = await isolatedBrowser(browser, info, "read");
    const { page, context } = session;
    try {
      await session.open();
      const initial = await session.verifySession();
      await dashboard(page).click();
      await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
      const draft = page.getByLabel("Descripción", { exact: true });
      await draft.fill("Borrador sintético UAT sin guardar");
      const mirror = await context.newPage();
      await mirror.goto(origin);
      await expect(dashboard(mirror)).toBeVisible();
      await mirror.reload();
      await expect(dashboard(mirror)).toBeVisible();
      checkpoint(info, "La segunda pestaña abrió y recargó con la misma sesión.");
      if (renew) {
        await mirror.clock.setFixedTime(new Date(Date.now() + 70 * 60_000));
        const refresh = mirror.waitForResponse(response => new URL(response.url()).origin === "https://securetoken.googleapis.com"
          && new URL(response.url()).pathname === "/v1/token" && response.ok(), { timeout: 18_000 });
        const report = mirror.waitForResponse(response => new URL(response.url()).pathname === "/api/reports/carry-over" && response.ok());
        await mirror.getByRole("button", { name: "Historial de arrastres", exact: true }).click();
        await refresh;
        const renewed = (await (await report).request().headerValue("authorization"))?.replace(/^Bearer /, "") ?? "";
        expect(renewed !== initial.token && tokenUid(renewed) === initial.uid).toBe(true);
        await expect(mirror.getByRole("region", { name: "Reconstrucción documentada" })).toBeVisible();
        info.annotations.push({ type: "actual", description: "Secure Token real devolvió HTTP 200, un token distinto del mismo UID y un informe autorizado. Se adelantó solo el reloj del navegador." });
      }
      await mirror.close();
      await page.bringToFront();
      await expect(draft).toHaveValue("Borrador sintético UAT sin guardar");
    } catch (error) { await failureArtifact(page, info); throw error; }
    finally { await context.close(); }
  });
}

test("UAT-04 salida global en el contexto de prueba", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  const { page, context } = session;
  try {
    await session.open();
    await session.verifySession();
    await dashboard(page).click();
    await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
    const draft = page.getByLabel("Descripción", { exact: true });
    await draft.fill("Borrador sintético de cierre");
    const mirror = await context.newPage();
    await mirror.goto(origin);
    await expect(dashboard(mirror)).toBeVisible();
    await signOut(mirror);
    for (const tab of [page, mirror]) await expect(tab.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
    await expect(draft).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
  } catch (error) { await failureArtifact(page, info); throw error; }
  finally { await context.close(); }
});

test("UAT-05 historial, estimación explícita y CSV", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  const { page } = session;
  try {
    await session.open();
    await session.verifySession();
    await dashboard(page).click();
    const report = page.getByRole("region", { name: "Historial de arrastres", exact: true });
    await report.getByRole("button", { name: "Historial de arrastres", exact: true }).click();
    await expect(report.getByRole("region", { name: "Reconstrucción documentada" })).toBeVisible();
    const filters = report.getByRole("form", { name: "Filtros del historial de arrastres" });
    await filters.getByRole("checkbox").check();
    await filters.getByRole("combobox", { name: "Categoría", exact: true }).selectOption("comida");
    const reply = page.waitForResponse(res => new URL(res.url()).pathname === "/api/reports/carry-over" && res.ok()
      && new URL(res.url()).searchParams.get("categoria") === "comida");
    await filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true }).click();
    const payload = await (await reply).json();
    expect(payload.opciones.categoria === "comida" && Array.isArray(payload.periodos)).toBe(true);
    await expect(report.getByRole("region", { name: "Estimación solicitada — límites actuales" })).toBeVisible();
    const downloaded = page.waitForEvent("download");
    await report.getByRole("button", { name: "Descargar CSV de arrastres", exact: true }).click();
    const csv = await downloaded;
    expect(csv.suggestedFilename()).toMatch(/^arrastres_.*_comida\.csv$/);
    const file = await csv.path();
    if (!file) throw new Error("No se descargó un archivo.");
    const text = await readFile(file, "utf8");
    expect(text.trim().split(/\r?\n/).length).toBe(payload.periodos.reduce((n: number, p: { detalles: unknown[] }) => n + p.detalles.length, 1));
    await csv.delete();
  } catch (error) { await failureArtifact(page, info); throw error; }
  finally { await session.context.close(); }
});

test("UAT-06 calendario compartido y fecha local", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  const { page } = session;
  try {
    await session.open();
    await session.verifySession();
    await dashboard(page).click();
    await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
    const date = page.getByLabel("Fecha", { exact: true });
    await date.fill("2026-01-31");
    await date.focus();
    await date.press("Alt+ArrowDown");
    const calendar = page.getByRole("dialog");
    await expect(calendar).toBeVisible();
    await expect(calendar.locator("[data-active-day=true]")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(date).toHaveValue("2026-02-01");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } catch (error) { await failureArtifact(page, info); throw error; }
  finally { await session.context.close(); }
});

test("BUG-UAT-001 altura y sincronización del selector", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  const { page } = session;
  try {
    await session.open();
    await session.verifySession();
    const form = await openCardAdmin(page);
    await form.getByRole("button", { name: "Agregar tarjeta", exact: true }).click();
    const select = form.getByLabel(/^Estrategia de pago/);
    await select.selectOption("pago_objetivo");
    await expect(form.getByLabel(/^Pago objetivo/)).toBeVisible();
    await form.getByRole("button", { name: /Saldo completo/ }).click();
    await expect(select).toHaveValue("saldo_completo");
    const height = (await select.boundingBox())?.height ?? 0;
    const adjacent = (await form.getByPlaceholder("Nombre de la tarjeta").boundingBox())?.height ?? 0;
    info.annotations.push({ type: "actual", description: `Selector ${Math.round(height)} px; nombre ${Math.round(adjacent)} px.` });
    expect(height).toBeGreaterThanOrEqual(46);
    expect(Math.abs(height - adjacent)).toBeLessThanOrEqual(2);
  } catch (error) { await failureArtifact(page, info); throw error; }
  finally { await session.context.close(); }
});

test("UAT-07 evidencia de creación inicial en staging", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  try {
    await session.open();
    const { uid, token } = await session.verifySession();
    const pointer = await readFirestore(uid, token, "auditoriaFinanciera", "cuentas", "documentos", "cuenta-gastos");
    const event = await readFirestore(uid, token, "historialCambios", pointer?.fields?.eventoId?.stringValue ?? "");
    expect(event?.fields?.accion?.stringValue).toBe("creado");
    expect(Number(event?.fields?.despues?.mapValue?.fields?.saldoInicial?.integerValue)).toBe(1000);
    info.annotations.push({ type: "actual", description: "Creación única de la cuenta de $1,000 verificada en el evento v1. Recalibración cubierta solo en emulador." });
  } finally { await session.context.close(); }
});

test("UAT-13 período cerrado sin cobertura verificable, consulta real", async ({ browser }, info) => {
  const session = await isolatedBrowser(browser, info, "read");
  try {
    await session.open();
    const { token } = await session.verifySession();
    const params = new URLSearchParams({ desde: "2026-11-01", hasta: "2026-11-30", categoria: "comida", zonaHoraria: "America/New_York" });
    const response = await fetch(`${origin}/api/reports/carry-over?${params}`, {
      headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.periodos.length).toBe(2);
    for (const period of payload.periodos) {
      expect(period.abierto).toBe(false);
      expect(period.detalles).toHaveLength(1);
      expect(period.detalles[0]).toMatchObject({ calidad: "no_disponible", generado: null, arrastreSaliente: null });
    }
    info.annotations.push({ type: "actual", description: "Dos quincenas cerradas sin cobertura histórica permanecen no disponibles. Reconstrucción con historial y restauración se comprueban en emulador." });
  } finally { await session.context.close(); }
});

test("UAT-13 comprobación del cierre natural de la fixture de arrastre", async ({ browser }, info) => {
  const day = process.env.UAT_CLOSED_DAY ?? "";
  const run = process.env.UAT_CLOSED_RUN ?? "";
  const expectedGasto = Number(process.env.UAT_CLOSED_GASTO);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^uat-[a-z0-9-]{5,33}$/.test(run) || !Number.isFinite(expectedGasto)) {
    blocked(info, "Falta la identificación y el gasto esperado de la quincena que se desea verificar.");
  }
  const session = await isolatedBrowser(browser, info, "read");
  try {
    await session.open();
    const { uid, token } = await session.verifySession();
    const fixture = await readFirestore(uid, token, "gastos", `${run}-arrastre`);
    expect(fixture?.fields?.fecha?.stringValue).toBe(day);
    const pointer = await readFirestore(uid, token, "auditoriaFinanciera", "configuracion", "documentos", "presupuestoFelo");
    const eventId = pointer?.fields?.eventoId?.stringValue;
    expect(Boolean(eventId)).toBe(true);
    const report = async (desde: string, hasta: string) => {
      const params = new URLSearchParams({ desde, hasta, categoria: "comida", zonaHoraria: "America/New_York" });
      const result = await fetch(`${origin}/api/reports/carry-over?${params}`, {
        headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
      });
      expect(result.status).toBe(200);
      return result.json();
    };
    const { periodos } = await report(day, day);
    expect(periodos).toHaveLength(1);
    if (periodos[0].abierto) blocked(info, "La quincena de la fixture aún no ha cerrado naturalmente.");
    expect(periodos[0].detalles[0]).toMatchObject({
      calidad: "reconstruido", presupuestoBase: 100, gasto: expectedGasto,
      generado: Math.round((100 - expectedGasto) * 100) / 100, eventoId: eventId,
    });
    const outgoing = periodos[0].detalles[0].arrastreSaliente;
    expect(outgoing).toBeLessThan(0);
    const next = new Date(`${periodos[0].fin}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const nextDay = next.toISOString().slice(0, 10);
    const onward = await report(nextDay, nextDay);
    expect(onward.periodos).toHaveLength(1);
    expect(onward.periodos[0].detalles[0]).toMatchObject({ calidad: "reconstruido", arrastreEntrante: outgoing });
    info.annotations.push({ type: "actual", description: "Cierre natural, reconstrucción con límite auditado y arrastre coincidente al inicio de la siguiente quincena." });
  } finally {
    await session.context.close();
  }
});

test("UAT-14 transición entre clientes reales en staging", async ({}, info) => {
  blocked(info, "La escritura legacy representativa pasó en staging. Falta ejecutar la transición con un cliente anterior auténtico.");
});

test("UAT-15 identidad dedicada lee su fixture y queda excluida del otro UID", async ({ browser }, info) => {
  const otherUid = process.env.UAT_ISOLATION_OWNER_UID ?? "";
  if (!uidPattern.test(otherUid)) blocked(info, "Falta el UID de aislamiento.");
  const inventory = JSON.parse(await readFile(process.env.UAT_EXISTING_DOCS_FILE ?? "", "utf8")) as Record<string, string>;
  const otherPath = Object.keys(inventory).find(name => name.startsWith(`${database}/documents/users/${otherUid}/gastos/`));
  if (!otherPath) blocked(info, "Falta una ruta protegida verificada.");
  const session = await isolatedBrowser(browser, info, "read");
  try {
    await session.open();
    const { uid, token } = await session.verifySession();
    expect(uid).not.toBe(otherUid);
    const headers = { Authorization: `Bearer ${token}` };
    const [own, foreign, admin] = await Promise.all([
      fetch(`${documents}/users/${uid}/gastos?pageSize=1`, { headers, redirect: "error" }),
      fetch(`${documents}/users/${otherUid}/gastos/${otherPath.split("/").at(-1)}`, { headers, redirect: "error" }),
      fetch(origin + "/api/admin/access-requests", { headers, redirect: "error" }),
    ]);
    expect([own.status, foreign.status, admin.status]).toEqual([200, 403, 403]);
    expect((await own.json()).documents).toHaveLength(1);
    info.annotations.push({ type: "actual", description: "Lectura propia 200; lectura cruzada y API administrativa 403. Cambio de cuenta y suspensión se validan en emulador." });
  } finally { await session.context.close(); }
});
