import { readFileSync } from "node:fs";
import { test, expect, type Locator } from "@playwright/test";
import { Timestamp } from "firebase-admin/firestore";
import { audited, created, login, metric, userRef } from "./fixtures";

// Synthetic configuration history establishes evidence for these report fixtures;
// this is never a migration or a claimed reconstruction of real past audit events.
async function seededHistory(uid: string) {
  const root = userRef(uid), date = Timestamp.fromDate(new Date("2026-09-01T12:00:00Z"));
  const config = { limites: { comida: { mensual: 200, quincenal: 100 }, gas: { mensual: 100, quincenal: 50 } }, actualizadoEn: date };
  await root.collection("configuracion").doc("presupuestoFelo").set(config);
  await root.collection("historialCambios").doc("historical-config").set({ version: 1, actorUid: uid, coleccion: "configuracion", documentoId: "presupuestoFelo", accion: "creado", fecha: date, antes: null, despues: config });
  await root.collection("auditoriaFinanciera").doc("configuracion").collection("documentos").doc("presupuestoFelo").set({ version: 1, eventoId: "historical-config" });
  for (const [id, fecha, monto] of [["historical-q1", "2026-10-03", 150], ["historical-q2", "2026-10-20", 100]] as const) await root.collection("gastos").doc(id).set({ concepto: `Gasto histórico ${id}`, fecha, monto, categoria: "comida", metodoPago: "tarjeta_credito", tarjetaId: "card", creadoEn: created });
}
async function summaryMetric(group: Locator, label: string, value: string) { await expect(group.getByText(label, { exact: true }).locator("..")).toContainText(value); }

test("historial distingue generación y arrastre aplicado, exporta CSV y refleja restauraciones sin duplicados", async ({ page }) => {
  const { uid, token } = await login(page); await seededHistory(uid);
  const report = page.getByRole("region", { name: "Historial de arrastres", exact: true });
  await report.getByRole("button", { name: "Historial de arrastres", exact: true }).click();
  const filters = report.getByRole("form", { name: "Filtros del historial de arrastres" });
  await expect(report.getByRole("button", { name: "Actualizar historial de arrastres", exact: true })).toBeEnabled();
  await expect(filters.getByRole("combobox", { name: "Mes", exact: true })).toBeEnabled();
  await filters.getByRole("combobox", { name: "Mes", exact: true }).selectOption("10");
  await filters.getByRole("combobox", { name: "Categoría", exact: true }).selectOption("comida");
  await filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true }).click();
  const metrics = report.getByRole("region", { name: "Reconstrucción documentada", exact: true });
  await summaryMetric(metrics, "Resultado neto generado", "-$50.00");
  await summaryMetric(metrics, "Déficits generados", "-$50.00");
  await summaryMetric(metrics, "Último arrastre reconstruido en el intervalo", "-$50.00");
  await report.getByText(/2026-10-Q2 · 2026-10-16 al 2026-10-31/).click();
  const details = report.getByRole("region", { name: "2026-10-Q2 Comida", exact: true });
  await summaryMetric(details, "Resultado generado antes de arrastre", "$0.00");
  await summaryMetric(details, "Arrastre entrante aplicado", "-$50.00");
  await summaryMetric(details, "Arrastre saliente aplicado", "-$50.00");
  const downloadEvent = page.waitForEvent("download");
  await report.getByRole("button", { name: "Descargar CSV de arrastres", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("arrastres_2026-10-01_2026-10-31_comida.csv");
  const file = await download.path(); if (!file) throw new Error("Missing downloaded report");
  const csv = readFileSync(file, "utf8"); expect(csv).toContain('"2026-10-Q1"'); expect(csv).toContain('"reconstruido"'); expect(csv.trim().split("\r\n")).toHaveLength(3);
  await metric(page, "Saldo actual", "$1,000.00");
  await report.screenshot({ path: test.info().outputPath("carry-over-desktop.png") });
  const original = await userRef(uid).collection("gastos").doc("historical-q1").get();
  const deleted = await page.request.delete("/api/movements/trash", { headers: { Authorization: token }, data: { coleccion: "gastos", documentoId: "historical-q1" } }); expect(deleted.status()).toBe(200);
  await filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true }).click();
  await summaryMetric(metrics, "Resultado neto generado", "+$100.00");
  const trash = await (await page.request.get("/api/movements/trash", { headers: { Authorization: token } })).json();
  const archived = trash.movimientos.find((m: { documentoId: string }) => m.documentoId === "historical-q1");
  const restored = await page.request.post("/api/movements/trash", { headers: { Authorization: token }, data: { id: archived.id } }); expect(restored.status()).toBe(200);
  await filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true }).click();
  await summaryMetric(metrics, "Resultado neto generado", "-$50.00");
  expect((await original.ref.get()).get("creadoEn")).toEqual(original.get("creadoEn"));
  await audited(uid, "gastos", "historical-q1", "recuperado");
  await metric(page, "Saldo actual", "$1,000.00");
});

test("sin historia no aplica límites actuales silenciosamente; estimaciones y filtros móviles son explícitos", async ({ page }) => {
  const { uid } = await login(page);
  const report = page.getByRole("region", { name: "Historial de arrastres", exact: true });
  await report.getByRole("button", { name: "Historial de arrastres", exact: true }).click();
  const filters = report.getByRole("form", { name: "Filtros del historial de arrastres" });
  const actual = report.getByRole("region", { name: "Reconstrucción documentada", exact: true });
  await summaryMetric(actual, "Resultado neto generado", "No disponible");
  await expect(report.getByText("Sin cobertura verificable", { exact: false })).toBeVisible();
  await filters.getByRole("checkbox").check();
  await filters.getByRole("combobox", { name: "Mes", exact: true }).selectOption("");
  await filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true }).click();
  await expect(report.getByRole("region", { name: "Estimación solicitada — límites actuales", exact: true })).toBeVisible();
  await summaryMetric(actual, "Resultado neto generado", "No disponible");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await report.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(filters.getByRole("button", { name: "Actualizar historial de arrastres", exact: true })).toBeVisible();
  }
  await page.screenshot({ path: test.info().outputPath("carry-over-mobile.png") });
  expect((await userRef(uid).collection("gastos").get()).size).toBe(0);
  expect((await userRef(uid).collection("configuracion").doc("presupuestoFelo").get()).exists).toBe(false);
  await metric(page, "Saldo actual", "$1,000.00");
});
