import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { blocked, checkpoint, dashboard, failureArtifact, findFixture, isolatedBrowser, openCardAdmin, readFirestore } from "./browser";
import { planData } from "../src/lib/budget/__tests__/installment-fixtures";
import { documents, origin, tokenUid } from "./identity";
import { localApp, localEmulator } from "./emulator";

const accountId = "cuenta-gastos";
const runId = process.env.UAT_RUN_ID ?? (localEmulator ? randomUUID().slice(0, 12) : "");
const labelFor = (caseId: string) => `UAT ${runId} ${caseId} ${randomUUID().slice(0, 8)}`;
const cash = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
type Identity = { uid: string; token: string };
type FirestoreValue = { integerValue?: string; doubleValue?: number; stringValue?: string; timestampValue?: string;
  referenceValue?: string; arrayValue?: object; mapValue?: { fields?: Fields } };
type Fields = Record<string, FirestoreValue>;
type Document = { name: string; fields: Fields };
const snapshots = ["ingresos", "gastos", "pagosFijos", "pagosTarjeta", "movimientosManuales"]
  .map(collection => `${collection}IncluidosEnSaldoInicial`);
const numeric = (value: FirestoreValue | undefined) => Number(value?.integerValue ?? value?.doubleValue ?? NaN);
const docId = (doc: Document) => doc.name.split("/").at(-1)!;

async function get(session: Identity, ...segments: string[]): Promise<Document | null> {
  return readFirestore(session.uid, session.token, ...segments);
}

async function fixture(session: Identity, collection: string, field: string, label: string) {
  let result: Document | null = null;
  await expect.poll(async () => {
    result = await findFixture(session.uid, session.token, collection, field, label) as Document | null;
    return !!result;
  }).toBe(true);
  return result!;
}

async function audited(identity: Identity, collection: string, id: string, action: string) {
  const pointer = await get(identity, "auditoriaFinanciera", collection, "documentos", id);
  const eventId = pointer?.fields.eventoId?.stringValue;
  expect(!!eventId && numeric(pointer?.fields.version) === 1).toBe(true);
  const event = await get(identity, "historialCambios", eventId!);
  expect(event && event.fields.actorUid?.stringValue === identity.uid && event.fields.coleccion?.stringValue === collection
    && event.fields.documentoId?.stringValue === id && event.fields.accion?.stringValue === action
    && numeric(event.fields.version) === 1 && !!event.fields.despues?.mapValue).toBe(true);
  const eventFields = event!.fields.despues.mapValue?.fields ?? {};
  if (collection === "cuentas" || collection === "planesCuotas") {
    // These sources are server-only. Compare the audit snapshot with the existing authorized read API.
    const path = collection === "cuentas" ? "/api/account/expense" : "/api/cards/installments";
    const res = await fetch((localEmulator ? localApp : origin) + path, {
      headers: { Authorization: `Bearer ${identity.token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    expect(res.status).toBe(200);
    const payload = await res.json();
    const correct = collection === "cuentas"
      ? payload.cuenta?.saldoInicial === numeric(eventFields.saldoInicial)
      : payload.planes?.some((p: { id: string; revision: number; principalOriginal: number }) =>
        p.id === id && p.revision === numeric(eventFields.revision) && p.principalOriginal === numeric(eventFields.principalOriginal));
    expect(correct === true).toBe(true);
    return { source: { name: id, fields: eventFields }, eventId: eventId! };
  }
  const source = await get(identity, collection, id);
  expect(!!source).toBe(true);
  // REST snapshots have the same typed representation; compare using booleans so failures never dump document data.
  const equal = (a: unknown, b: unknown): boolean => {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    const first = a as Record<string, unknown>, second = b as Record<string, unknown>;
    return Object.keys(first).length === Object.keys(second).length && Object.keys(first).every(key => equal(first[key], second[key]));
  };
  expect(equal(eventFields, source!.fields)).toBe(true);
  return { source: source!, eventId: eventId! };
}

async function withWrites(browser: Browser, info: TestInfo, run: (page: Page, identity: Identity, account: Document | null) => Promise<void>) {
  if (localEmulator) {
    const { login } = await import("../e2e/fixtures");
    const context = await browser.newContext({ timezoneId: "America/New_York" });
    try {
      const page = await context.newPage();
      const seeded = !info.title.startsWith("UAT-07");
      const { uid, token } = await login(page, seeded, false);
      const identity = { uid, token: token.slice(7) };
      info.annotations.push({ type: "version", description: "Código local · Firebase demo emulado" },
        { type: "browser", description: browser.version() });
      await run(page, identity, seeded ? { name: accountId, fields: {} } : null);
    } finally { await context.close(); }
    return;
  }
  if (!/^[a-zA-Z0-9-]{8,40}$/.test(runId)) blocked(info, "Falta un ID único de ejecución para identificar todas las fixtures.");
  if (info.title.startsWith("UAT-07") && (process.env.UAT_AUTOMATION_PASSWORD === "1" || process.env.UAT_CLEAN_UID !== process.env.UAT_WRITE_UID)) {
    blocked(info, "La configuración y recalibración bancaria requieren su propia autorización.");
  }
  info.annotations.push({ type: "checkpoint", description: `Ejecución sintética ${runId}.` });
  const session = await isolatedBrowser(browser, info, "write");
  try {
    await session.open();
    const identity = await session.verifySession();
    const pointer = await get(identity, "auditoriaFinanciera", "cuentas", "documentos", accountId);
    const accountEventId = pointer?.fields.eventoId?.stringValue;
    const event = accountEventId ? await get(identity, "historialCambios", accountEventId) : null;
    const currentFields = event?.fields.despues?.mapValue?.fields;
    const account = currentFields ? { name: accountId, fields: currentFields } : null;
    if (!account && (process.env.UAT_CLEAN_UID !== identity.uid
      || (process.env.UAT_AUTOMATION_PASSWORD === "1" && !info.title.startsWith("UAT-INITIAL ")))) {
      blocked(info, "Sin evidencia de una cuenta bancaria auditada. Para una cuenta nueva verificada, confirma explícitamente UAT_CLEAN_UID.");
    }
    if (account && snapshots.some(field => !account.fields[field]?.arrayValue)) {
      blocked(info, "La cuenta existente podría disparar una actualización legacy al leerla. Se conserva intacta.");
    }
    session.enableWrites();
    if (info.title.startsWith("UAT-INITIAL ")) {
      if (account) blocked(info, "La cuenta dedicada ya está configurada; se conserva su saldo inicial.");
      await session.authorizeInitialAccount();
    }
    await session.page.reload();
    await expect(dashboard(session.page)).toBeVisible();
    checkpoint(info, "UID de pruebas verificado. Fixture nueva; quedan intactos los registros manuales.");
    await run(session.page, identity, account);
  } catch (error) {
    await failureArtifact(session.page, info);
    throw error;
  } finally { await session.context.close(); }
}

async function createCard(page: Page, identity: Identity, label: string, initial = 100, cutoff = 15) {
  const dialog = await openCardAdmin(page);
  await dialog.getByRole("button", { name: "Agregar tarjeta", exact: true }).click();
  await dialog.getByPlaceholder("Nombre de la tarjeta").fill(label);
  await dialog.getByLabel(/^Saldo inicial/).fill(String(initial));
  await dialog.getByLabel(/^Día de corte/).fill(String(cutoff));
  await dialog.getByLabel(/^Día de pago/).fill("25");
  await dialog.getByRole("button", { name: "Crear tarjeta", exact: true }).click();
  await expect(dialog.getByText(label, { exact: true })).toBeVisible();
  const card = await fixture(identity, "tarjetasCredito", "nombre", label);
  await audited(identity, "tarjetasCredito", docId(card), "creado");
  await dialog.getByRole("button", { name: "Cerrar administrador de tarjetas" }).click();
  return docId(card);
}

async function movement(page: Page, type: "Gasto" | "Pago", label: string, amount: number) {
  await dashboard(page).click();
  const toggle = page.locator('button[aria-controls="variable-movement-form-content"]');
  if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
  await page.getByRole("button", { name: type, exact: true }).click();
  await page.getByLabel("Descripción", { exact: true }).fill(label);
  await page.getByLabel("Monto", { exact: true }).fill(String(amount));
  return page.locator("#variable-movement-form-content form");
}

async function purchase(page: Page, identity: Identity, cardId: string, label: string, amount: number, state: string) {
  const form = await movement(page, "Gasto", label, amount);
  await form.getByLabel("Tarjeta utilizada").selectOption(cardId);
  await form.getByLabel("Estado de la transacción").selectOption(state);
  await form.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await expect(page.getByRole("button", { name: `Editar ${label}`, exact: true })).toBeVisible();
  const stored = await fixture(identity, "gastos", "concepto", label);
  expect(numeric(stored.fields.monto) === amount && stored.fields.estadoTarjeta?.stringValue === state).toBe(true);
  const audit = await audited(identity, "gastos", docId(stored), "creado");
  return { id: docId(stored), ...audit };
}

async function payment(page: Page, identity: Identity, cardId: string, label: string, amount: number, external: boolean) {
  const form = await movement(page, "Pago", label, amount);
  await form.getByLabel("Tarjeta pagada").selectOption(cardId);
  await form.locator("#movimiento-origen-fondos").selectOption(external ? "cuenta_externa" : "cuenta_gastos");
  await form.getByLabel("Estado del pago en la tarjeta").selectOption("contabilizada");
  await form.getByLabel("Estado del retiro bancario").selectOption(external ? "completado" : "pendiente");
  await form.getByRole("button", { name: "Registrar pago", exact: true }).click();
  await expect(page.getByRole("button", { name: `Editar ${label}`, exact: true })).toBeVisible();
  const stored = await fixture(identity, "pagosTarjeta", "concepto", label);
  expect(numeric(stored.fields.monto) === amount && stored.fields.estadoTarjeta?.stringValue === "contabilizada"
    && stored.fields.origenFondos?.stringValue === (external ? "cuenta_externa" : "cuenta_gastos")
    && stored.fields.estadoBanco?.stringValue === (external ? "completado" : "pendiente")).toBe(true);
  await audited(identity, "pagosTarjeta", docId(stored), "creado");
  return stored;
}

const bankMetric = (page: Page) => page.getByText("Saldo actual", { exact: true }).first().locator("..");
async function bankBaseline(page: Page) {
  const metric = bankMetric(page);
  await expect(metric).toContainText(/\$[\d,.]+/);
  const match = (await metric.innerText()).match(/(-?)\$([\d,.]+)/);
  if (!match) throw new Error("Saldo bancario no disponible.");
  return (match[1] ? -1 : 1) * Number(match[2].replaceAll(",", ""));
}

async function auditedBankBaseline(page: Page, identity: Identity, account: Document) {
  if (process.env.UAT_AUTOMATION_PASSWORD !== "1") return bankBaseline(page);
  if (tokenUid(identity.token) !== identity.uid) throw new Error("Sesión fuera del UID de la corrida.");
  const amounts = async (collection: string, affectsCash: (fields: Fields) => boolean) => {
    const res = await fetch(`${documents}/users/${identity.uid}/${collection}?pageSize=100`, {
      headers: { Authorization: `Bearer ${identity.token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`No se pudo cotejar el saldo con ${collection}: HTTP ${res.status}.`);
    const payload = await res.json() as { documents?: Document[]; nextPageToken?: string };
    if (payload.nextPageToken) throw new Error("La cuenta supera el alcance de fixtures de la corrida.");
    return (payload.documents ?? []).filter(doc => affectsCash(doc.fields)).reduce((sum, doc) => sum + numeric(doc.fields.monto), 0);
  };
  const [income, debit, cards] = await Promise.all([
    amounts("ingresos", f => f.estado?.stringValue === "recibido"),
    amounts("gastos", f => ["debito", "cuenta_bancaria"].includes(f.metodoPago?.stringValue ?? "")),
    amounts("pagosTarjeta", f => f.estadoBanco?.stringValue === "completado" && f.origenFondos?.stringValue === "cuenta_gastos"),
  ]);
  const expected = numeric(account.fields.saldoInicial) + income - debit - cards;
  await expect(bankMetric(page)).toContainText(cash(expected));
  return expected;
}

async function cardBalance(page: Page, name: string, amount: number, pending?: number) {
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  const region = page.getByRole("region", { name: `Pendientes y proyección de ${name}`, exact: true });
  const card = page.getByRole("article").filter({ has: region });
  await expect(card.getByText("Saldo actual", { exact: true }).locator("..")).toContainText(cash(amount));
  if (pending !== undefined) {
    await expect(region.getByText("Compras pendientes", { exact: true }).locator("..")).toContainText(cash(pending));
    await expect(region.getByText("Deuda proyectada", { exact: true }).locator("..")).toContainText(cash(amount + pending));
  }
}

test("UAT-07 configuración inicial y recalibración en cuenta nueva", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity, account) => {
    if (account) blocked(info, "La cuenta manual ya está configurada. Se requiere una cuenta sintética separada para este caso.");
    await expect(page.getByText("La cuenta todavía no tiene un saldo inicial.")).toBeVisible();
    await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
    await expect(page.getByText("No hay tarjetas configuradas", { exact: true })).toBeVisible();
    await dashboard(page).click();
    for (const [button, amount, action] of [["Configurar", 1000, "creado"], ["Recalibrar", 1100, "recalibrado"]] as const) {
      await page.getByRole("button", { name: button, exact: true }).click();
      await page.getByLabel("Saldo de la cuenta", { exact: true }).fill(String(amount));
      await page.getByRole("button", { name: "Guardar cuenta", exact: true }).click();
      await expect(bankMetric(page)).toContainText(cash(amount));
      const audit = await audited(identity, "cuentas", accountId, action);
      expect(numeric(audit.source.fields.saldoInicial)).toBe(amount);
    }
  });
});

test("UAT-INITIAL configuración inicial autorizada de $1,000", async ({ browser }, info) => {
  if (localEmulator || process.env.UAT_AUTOMATION_PASSWORD !== "1") test.skip();
  await withWrites(browser, info, async (page, identity) => {
    await expect(page.getByText("La cuenta todavía no tiene un saldo inicial.")).toBeVisible();
    await page.getByRole("button", { name: "Configurar", exact: true }).click();
    await page.getByLabel("Nombre de la cuenta", { exact: true }).fill(labelFor("banco"));
    await page.getByLabel("Saldo de la cuenta", { exact: true }).fill("1000");
    await page.getByRole("button", { name: "Guardar cuenta", exact: true }).click();
    await expect(bankMetric(page)).toContainText("$1,000.00");
    expect(numeric((await audited(identity, "cuentas", accountId, "creado")).source.fields.saldoInicial)).toBe(1000);
    info.annotations.push({ type: "actual", description: "Saldo inicial de $1,000.00 confirmado en el banco y su evento de creación v1." });
  });
});

test("UAT-08 tarjeta, transición pendiente y auditoría sin duplicados", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity) => {
    const name = labelFor("08");
    const cardId = await createCard(page, identity, name);
    const dialog = await openCardAdmin(page);
    await dialog.getByRole("article").filter({ hasText: name }).getByRole("button", { name: "Editar", exact: true }).click();
    await dialog.getByLabel(/^Límite de crédito/).fill("300");
    await dialog.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Agregar tarjeta", exact: true })).toBeVisible();
    expect(numeric((await audited(identity, "tarjetasCredito", cardId, "editado")).source.fields.limiteCredito)).toBe(300);
    await dialog.getByRole("button", { name: "Cerrar administrador de tarjetas" }).click();
    const label = labelFor("08-compra");
    const original = await purchase(page, identity, cardId, label, 75, "pendiente");
    await cardBalance(page, name, 100, 75);
    await dashboard(page).click();
    const post = page.getByRole("button", { name: `Contabilizar ${label}`, exact: true });
    await post.evaluate(node => { if (node instanceof HTMLButtonElement) { node.click(); node.click(); } });
    await expect(post).toHaveCount(0);
    const posted = await fixture(identity, "gastos", "concepto", label);
    expect(docId(posted) === original.id && posted.fields.estadoTarjeta?.stringValue === "contabilizada"
      && posted.fields.creadoEn?.timestampValue === original.source.fields.creadoEn?.timestampValue).toBe(true);
    const edited = await audited(identity, "gastos", original.id, "editado");
    expect(edited.eventId !== original.eventId).toBe(true);
    await cardBalance(page, name, 175, 0);
  });
});

test("UAT-09 pagos propios, liquidación bancaria y fondos externos", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity, account) => {
    if (!account) blocked(info, "Se requiere una cuenta sintética calibrada para comparar los retiros.");
    const initial = await auditedBankBaseline(page, identity, account);
    const name = labelFor("09"), cardId = await createCard(page, identity, name);
    const label = labelFor("09-propio");
    const own = await payment(page, identity, cardId, label, 40, false);
    await cardBalance(page, name, 60);
    await dashboard(page).click();
    await expect(bankMetric(page)).toContainText(cash(initial));
    await page.getByRole("button", { name: `Editar ${label}`, exact: true }).click();
    await page.getByLabel("Estado del retiro bancario").selectOption("completado");
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(bankMetric(page)).toContainText(cash(initial - 40));
    const updated = (await audited(identity, "pagosTarjeta", docId(own), "editado")).source;
    expect(updated.fields.estadoBanco?.stringValue === "completado" && updated.fields.estadoTarjeta?.stringValue === "contabilizada").toBe(true);
    await payment(page, identity, cardId, labelFor("09-externo"), 20, true);
    await cardBalance(page, name, 40);
    await page.reload();
    await expect(bankMetric(page)).toContainText(cash(initial - 40));
  });
});

test("UAT-11 financiamiento parcial y cargos confirmados del emisor", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity) => {
    const today = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
    const plusDays = (days: number) => new Date(Date.parse(today + "T12:00:00Z") + days * 86400_000).toISOString().slice(0, 10);
    const name = labelFor("11"), cardId = await createCard(page, identity, name, 0, Number(plusDays(10).slice(-2)));
    const buy = await purchase(page, identity, cardId, labelFor("11-compra"), 100, "contabilizada");
    const id = labelFor("plan").replaceAll(" ", "-");
    const description = labelFor("11-plan");
    const data = planData({ tarjetaId: cardId, descripcion: description, origen: "compra", gastoId: buy.id,
      principalOriginal: 60, capitalPendienteInicial: 60, fechaInicio: today, fechaFotografia: today,
      modelo: "personalizado", frecuencia: "personalizada", cuotasTotales: 2, cuotasRestantesIniciales: 2,
      cuotas: [{ numero: 1, fecha: plusDays(5), principal: 30, interes: 3, comision: 2 },
        { numero: 2, fecha: plusDays(35), principal: 30, interes: 2, comision: 1 }] });
    const save = async (revision: number, changes: Partial<typeof data>) => {
      const result = await page.evaluate(async ({ origin, token, id, revision, datos }) => {
        return (await fetch(origin + "/api/cards/installments", { method: "PUT", redirect: "error",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ id, revision, datos }) })).status;
      }, { origin: localEmulator ? localApp : origin, token: identity.token, id, revision, datos: { ...data, ...changes } });
      expect(result).toBe(200);
    };
    await save(0, {});
    await audited(identity, "planesCuotas", id, "creado");
    await cardBalance(page, name, 100);
    const plan = page.getByRole("region", { name: "Planes de cuotas", exact: true }).filter({ hasText: description });
    await plan.locator("summary").filter({ hasText: description }).click();
    await expect(plan.getByText("Coste total estimado según calendario", { exact: true }).locator("..")).toContainText("$8.00");
    await expect(plan.getByText("Intereses / comisiones realmente contabilizados", { exact: true }).locator("..")).toContainText("$0.00 / $0.00");
    await plan.getByRole("button", { name: "Editar, asignar pago o liquidar" }).click();
    await expect(plan.getByText(/^Reserva bancaria actual de esta tarjeta:/)).toContainText("tarjeta: $35.00.");
    const interest = await purchase(page, identity, cardId, labelFor("11-interes"), 3, "contabilizada");
    const fee = await purchase(page, identity, cardId, labelFor("11-comision"), 2, "contabilizada");
    const cargos = [{ gastoId: interest.id, tipo: "interes" as const, monto: 3 },
      { gastoId: fee.id, tipo: "comision" as const, monto: 2 }];
    await save(1, { cargos });
    await audited(identity, "planesCuotas", id, "editado");
    await cardBalance(page, name, 105);
    const early = await payment(page, identity, cardId, labelFor("11-anticipo"), 20, true);
    const earlyAllocation = { pagoId: docId(early), tipo: "anticipado" as const, cuota: 1, principal: 20, interes: 0, comision: 0 };
    const verifiedEarly = { pagoId: docId(early), monto: 20, fecha: early.fields.fecha.stringValue! };
    await save(2, { cargos, asignaciones: [earlyAllocation], pagosVerificados: [verifiedEarly] });
    await audited(identity, "planesCuotas", id, "editado");
    await cardBalance(page, name, 85);
    const payoff = await payment(page, identity, cardId, labelFor("11-liquidacion"), 45, true);
    await save(3, { cargos, asignaciones: [earlyAllocation, { pagoId: docId(payoff), tipo: "liquidacion", cuota: 0, principal: 40, interes: 3, comision: 2 }],
      pagosVerificados: [verifiedEarly, { pagoId: docId(payoff), monto: 45, fecha: payoff.fields.fecha.stringValue! }] });
    await audited(identity, "planesCuotas", id, "editado");
    await cardBalance(page, name, 40);
    const summary = plan.locator("summary").filter({ hasText: description });
    if (await summary.locator("..").getAttribute("open") === null) await summary.click();
    await expect(plan.getByText("Principal pendiente del plan", { exact: true }).locator("..")).toContainText("$0.00");
    await expect(plan.getByText("Intereses / comisiones realmente contabilizados", { exact: true }).locator("..")).toContainText("$3.00 / $2.00");
    info.annotations.push({ type: "actual", description: "Reserva a cinco días de $35, cargos futuros separados, anticipo y liquidación sin duplicar deuda." });
  });
});

test("UAT-10 ingreso y gasto variable con efectos bancarios independientes", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity, account) => {
    if (!account) blocked(info, "El escenario de ingresos y gastos necesita una cuenta ya calibrada.");
    const initial = await auditedBankBaseline(page, identity, account);
    const existingDeposit = process.env.UAT_RESUME_INCOME;
    if (existingDeposit && !existingDeposit.startsWith(`UAT ${runId} 10-ingreso `)) throw new Error("Ingreso de otra corrida.");
    const deposit = existingDeposit ?? labelFor("10-ingreso");
    if (!existingDeposit) {
      await page.locator('button[aria-controls="income-cycle-details"]').click();
      await page.getByRole("button", { name: "Otro depósito", exact: true }).click();
      const form = page.getByRole("dialog").locator("form");
      await form.getByLabel("Descripción", { exact: true }).fill(deposit);
      await form.getByLabel(/^Monto/).fill("30");
      await form.getByRole("button", { name: "Registrar depósito", exact: true }).click();
      await expect(form).toHaveCount(0);
    }
    const income = await fixture(identity, "ingresos", "descripcion", deposit);
    expect(numeric(income.fields.monto)).toBe(30);
    await audited(identity, "ingresos", docId(income), "creado");
    const afterDeposit = initial + (existingDeposit ? 0 : 30);
    await expect(bankMetric(page)).toContainText(cash(afterDeposit));
    const label = labelFor("10-gasto");
    const expense = await movement(page, "Gasto", label, 10);
    const card = expense.getByLabel("Tarjeta utilizada");
    if (await card.isEnabled()) await card.selectOption("");
    else await expect(card).toHaveValue("");
    await expense.getByRole("button", { name: "Registrar gasto", exact: true }).click();
    await expect(page.getByRole("button", { name: `Editar ${label}`, exact: true })).toBeVisible();
    const stored = await fixture(identity, "gastos", "concepto", label);
    expect(numeric(stored.fields.monto) === 10 && stored.fields.metodoPago?.stringValue === "debito").toBe(true);
    await audited(identity, "gastos", docId(stored), "creado");
    await expect(bankMetric(page)).toContainText(cash(afterDeposit - 10));
  });
});

test("UAT-12 ahorro apartado y pago parcial de un gasto fijo con tarjeta", async ({ browser }, info) => {
  await withWrites(browser, info, async (page, identity, account) => {
    if (!account) blocked(info, "El escenario de reservas requiere una cuenta ya calibrada.");
    const initial = await auditedBankBaseline(page, identity, account);
    const existingGoal = process.env.UAT_RESUME_GOAL;
    if (existingGoal && !existingGoal.startsWith(`UAT ${runId} 12-ahorro `)) throw new Error("Meta de otra corrida.");
    const goalName = existingGoal ?? labelFor("12-ahorro");
    if (!existingGoal) {
      await page.getByText("Metas de ahorro", { exact: true }).click();
      await page.getByRole("button", { name: "Nueva meta", exact: true }).click();
      await page.getByLabel("Nombre de la meta").fill(goalName);
      await page.getByLabel("Objetivo en dólares").fill("60");
      await page.getByRole("button", { name: "Guardar meta" }).click();
    }
    const goal = await fixture(identity, "metasAhorro", "nombre", goalName);
    if (!existingGoal) {
      await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: goalName, exact: true }) })
        .getByRole("button", { name: "Apartar", exact: true }).click();
      await page.getByLabel("Importe a apartar").fill("25");
      await page.getByRole("button", { name: "Guardar apartado" }).click();
    }
    await expect.poll(async () => numeric((await get(identity, "metasAhorro", docId(goal)))?.fields.apartado)).toBe(25);
    await audited(identity, "metasAhorro", docId(goal), "editado");
    await expect(bankMetric(page)).toContainText(cash(initial));

    const calendar = await page.evaluate(() => {
      const today = new Date();
      const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2, 12);
      return { cutoff: cutoff.getDate(), half: today.getDate() <= 15 ? "1" : "2" };
    });
    const name = labelFor("12-tarjeta"), card = await createCard(page, identity, name, 0, calendar.cutoff);
    const fixed = labelFor("12-fijo");
    await page.getByRole("tab", { name: "Gastos fijos", exact: true }).click();
    await page.getByRole("button", { name: "Configurar gastos fijos", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Agregar gasto fijo", exact: true }).click();
    await dialog.getByLabel("Descripción", { exact: true }).fill(fixed);
    await dialog.getByLabel("Monto mensual", { exact: true }).fill("145");
    await dialog.getByLabel("Día de vencimiento", { exact: true }).fill("15");
    await dialog.getByRole("combobox", { name: /Quincena presupuestaria/ }).selectOption(calendar.half);
    await dialog.getByRole("combobox", { name: /Método de pago preferido/ }).selectOption("tarjeta");
    await dialog.getByPlaceholder("Ej. Walmart", { exact: true }).fill(card);
    await dialog.getByRole("button", { name: "Crear gasto fijo", exact: true }).click();
    await expect(dialog.getByText(fixed, { exact: true })).toBeVisible();
    const stored = await fixture(identity, "compromisosFijos", "descripcion", fixed);
    await audited(identity, "compromisosFijos", docId(stored), "creado");
    await dialog.getByRole("button", { name: "Cerrar configuración" }).click();
    await page.getByRole("button", { name: new RegExp(fixed) }).click();
    await page.getByRole("button", { name: "Registrar pago o transferencia", exact: true }).click();
    const paymentForm = page.getByRole("dialog", { name: fixed, exact: true });
    await paymentForm.locator('label[for="pago-fijo-monto-otro"]').click();
    await paymentForm.getByLabel("Otro monto", { exact: true }).fill("50");
    await paymentForm.locator("#pago-fijo-metodo").selectOption("tarjeta");
    await paymentForm.getByRole("button", { name: "Registrar pago", exact: true }).click();
    await expect(paymentForm).toHaveCount(0);
    const paid = await fixture(identity, "pagosFijos", "compromisoId", docId(stored));
    expect(numeric(paid.fields.monto) === 50 && paid.fields.tarjetaId?.stringValue === card).toBe(true);
    await audited(identity, "pagosFijos", docId(paid), "creado");
    await cardBalance(page, name, 50);
    await dashboard(page).click();
    await expect(bankMetric(page)).toContainText(cash(initial));
    await page.getByRole("button", { name: /Desglose de la cuenta/ }).click();
    await page.getByRole("button", { name: /Dinero comprometido/ }).click();
    await expect(page.getByText("Reservas fijas", { exact: true }).locator("../..")).toContainText("$145.00");
    await expect(page.getByText("Solapamiento", { exact: true }).locator("../..")).toContainText("$50.00");
    await expect(page.getByText("Ahorro apartado", { exact: true }).locator("../..")).toContainText("$25.00");
    info.annotations.push({ type: "actual", description: "Ahorro $25, fijo parcial $50, reserva fija $145 y solapamiento $50; sin salida bancaria." });
  });
});
