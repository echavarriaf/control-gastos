import { test, expect } from "@playwright/test";
import { audited, created, db, login, metric, userRef } from "./fixtures";

test("Google emulado respeta solicitud, autorización, persistencia y aislamiento", async ({ page, browser }) => {
  const { uid, token } = await login(page);
  await metric(page, "Saldo actual", "$1,000.00");
  await page.reload();
  await metric(page, "Saldo actual", "$1,000.00");
  await db.doc("users/other-user/gastos/private").set({ concepto: "Private other user" });
  const forbidden = await page.request.get("http://127.0.0.1:8085/v1/projects/demo-presupuesto-e2e/databases/(default)/documents/users/other-user/gastos/private", { headers: { authorization: token } });
  expect(forbidden.status()).toBe(403);
  const second = await browser.newContext();
  try {
    const otherPage = await second.newPage();
    const other = await login(otherPage, false);
    expect(other.uid).not.toBe(uid);
    await expect(otherPage.getByText("La cuenta todavía no tiene un saldo inicial.")).toBeVisible();
    await expect(otherPage.getByText("Banco E2E", { exact: true })).toHaveCount(0);
  } finally { await second.close(); }
});

test("reconocimiento de tarjeta y retiro bancario cambian independientemente; externos no retiran efectivo", async ({ page }) => {
  const { uid } = await login(page);
  await page.getByRole("tab", { name: "Comida y Gas" }).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await page.getByRole("button", { name: "Pago", exact: true }).click();
  await page.getByLabel("Descripción", { exact: true }).fill("Pago propio E2E");
  await page.getByLabel("Monto", { exact: true }).fill("40");
  await page.getByLabel("Tarjeta pagada").selectOption("card");
  await page.getByLabel("Estado del pago en la tarjeta").selectOption("pendiente");
  await page.getByLabel("Estado del retiro bancario").selectOption("pendiente");
  await page.locator("form").getByRole("button", { name: "Registrar pago", exact: true }).click();
  await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Editar Pago propio E2E" })).toBeVisible();
  const payments = userRef(uid).collection("pagosTarjeta");
  const payment = (await payments.get()).docs[0];
  const originalCreation = payment.get("creadoEn");
  await audited(uid, "pagosTarjeta", payment.id, "creado");
  await metric(page, "Saldo actual", "$1,000.00");
  await metric(page, "Comprometido", "$100.00");
  for (const [issuer, bank, cash, reserved] of [
    ["contabilizada", "pendiente", "$1,000.00", "$100.00"],
    ["contabilizada", "completado", "$960.00", "$60.00"],
    ["pendiente", "completado", "$960.00", "$60.00"],
    ["contabilizada", "completado", "$960.00", "$60.00"],
  ]) {
    await page.getByRole("button", { name: "Editar Pago propio E2E" }).click();
    await page.getByLabel("Estado del pago en la tarjeta").selectOption(issuer);
    await page.getByLabel("Estado del retiro bancario").selectOption(bank);
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => {
      const stored = await payment.ref.get();
      return [stored.get("estadoTarjeta"), stored.get("estadoBanco")];
    }).toEqual([issuer, bank]);
    await audited(uid, "pagosTarjeta", payment.id, "editado");
    await metric(page, "Saldo actual", cash);
    await metric(page, "Comprometido", reserved);
  }
  expect((await payment.ref.get()).get("creadoEn")).toEqual(originalCreation);
  // Wait for the edit's async handler to finish closing before opening a new payment.
  await page.locator('button[aria-controls="variable-movement-form-content"]').click();
  await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "true");
  await page.getByLabel("Descripción", { exact: true }).fill("Pago externo E2E");
  await page.getByLabel("Monto", { exact: true }).fill("20");
  await page.locator("#movimiento-origen-fondos").selectOption("cuenta_externa");
  await page.getByLabel("Estado del pago en la tarjeta").selectOption("contabilizada");
  await page.getByLabel("Estado del retiro bancario").selectOption("completado");
  await page.locator("form").getByRole("button", { name: "Registrar pago", exact: true }).click();
  await expect(page.getByRole("button", { name: "Editar Pago externo E2E" })).toBeVisible();
  const external = (await payments.where("concepto", "==", "Pago externo E2E").get()).docs[0];
  await audited(uid, "pagosTarjeta", external.id, "creado");
  await metric(page, "Saldo actual", "$960.00");
  await metric(page, "Comprometido", "$40.00");
  await metric(page, "Disponible real", "$920.00");
});

test("ahorro solo reserva; recalibrar conserva apartados y no reproduce movimientos incluidos", async ({ page }) => {
  const { uid } = await login(page);
  await userRef(uid).collection("gastos").doc("legacy-debit").set({ concepto: "Débito previo E2E", monto: 50,
    categoria: "comida", metodoPago: "debito", tarjetaId: null, fecha: "2026-11-04", creadoEn: created });
  await metric(page, "Saldo actual", "$950.00");
  await page.getByText("Metas de ahorro", { exact: true }).click();
  await page.getByRole("button", { name: "Nueva meta", exact: true }).click();
  await page.getByLabel("Nombre de la meta").fill("Emergencias E2E");
  await page.getByLabel("Objetivo en dólares").fill("200");
  await page.getByRole("button", { name: "Guardar meta" }).click();
  await page.getByRole("button", { name: "Apartar", exact: true }).click();
  await page.getByLabel("Importe a apartar").fill("100");
  await page.getByRole("button", { name: "Guardar apartado" }).click();
  const goals = userRef(uid).collection("metasAhorro");
  await expect.poll(async () => (await goals.get()).docs[0]?.get("apartado")).toBe(100);
  const goal = (await goals.get()).docs[0];
  await audited(uid, "metasAhorro", goal.id, "editado");
  await metric(page, "Saldo actual", "$950.00");
  await metric(page, "Disponible real", "$750.00");
  expect((await userRef(uid).collection("movimientosCuenta").get()).size).toBe(0);
  expect((await userRef(uid).collection("pagosTarjeta").get()).size).toBe(0);
  await page.getByRole("button", { name: "Recalibrar", exact: true }).click();
  await page.getByLabel("Saldo de la cuenta", { exact: true }).fill("1200");
  await page.getByRole("button", { name: "Guardar cuenta", exact: true }).click();
  await metric(page, "Saldo actual", "$1,200.00");
  await metric(page, "Disponible real", "$1,000.00");
  const account = await userRef(uid).collection("cuentas").doc("cuenta-gastos").get();
  expect(account.get("gastosIncluidosEnSaldoInicial")).toContain("legacy-debit");
  expect((await goal.ref.get()).get("apartado")).toBe(100);
  await audited(uid, "cuentas", "cuenta-gastos", "recalibrado");
  await page.reload();
  await metric(page, "Saldo actual", "$1,200.00");
  await metric(page, "Disponible real", "$1,000.00");
});

test("compra pendiente se contabiliza sobre el mismo documento y se elimina/restaura con auditoría", async ({ page }) => {
  const { uid, token } = await login(page);
  await page.getByRole("tab", { name: "Comida y Gas" }).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await page.getByLabel("Descripción", { exact: true }).fill("Compra E2E");
  await page.getByLabel("Monto", { exact: true }).fill("75");
  await page.getByLabel("Tarjeta utilizada").selectOption("card");
  await page.getByLabel("Estado de la transacción").selectOption("pendiente");
  await page.locator("form").getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Editar Compra E2E" })).toBeVisible();
  const collection = userRef(uid).collection("gastos");
  const purchase = (await collection.get()).docs[0];
  const original = purchase.data();
  const createdEvent = await audited(uid, "gastos", purchase.id, "creado");
  const documents = "http://127.0.0.1:8085/v1/projects/demo-presupuesto-e2e/databases/(default)/documents";
  const unaudited = await page.request.patch(`${documents}/users/${uid}/gastos/${purchase.id}?updateMask.fieldPaths=monto`, {
    headers: { authorization: token }, data: { fields: { monto: { doubleValue: 76 } } },
  });
  expect(unaudited.status()).toBe(403);
  const rewrite = await page.request.patch(`${documents}/users/${uid}/historialCambios/${createdEvent.id}?updateMask.fieldPaths=accion`, {
    headers: { authorization: token }, data: { fields: { accion: { stringValue: "editado" } } },
  });
  expect(rewrite.status()).toBe(403);
  expect((await purchase.ref.get()).data()).toEqual(original);
  await metric(page, "Saldo actual", "$1,000.00");
  await metric(page, "Comprometido", "$100.00");
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  const pending = page.getByRole("region", { name: "Pendientes y proyección de Visa E2E" });
  await expect(pending).toContainText("$75.00");
  await expect(pending).toContainText("$175.00");
  await page.getByRole("tab", { name: "Comida y Gas" }).click();
  await page.getByRole("button", { name: "Editar Compra E2E" }).click();
  await page.getByLabel("Estado de la transacción").selectOption("contabilizada");
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "false");
  await expect.poll(async () => (await purchase.ref.get()).get("estadoTarjeta")).toBe("contabilizada");
  expect((await collection.get()).size).toBe(1);
  expect((await purchase.ref.get()).get("creadoEn")).toEqual(original.creadoEn);
  const posted = (await purchase.ref.get()).data();
  await audited(uid, "gastos", purchase.id, "editado");
  await metric(page, "Comprometido", "$175.00");
  page.on("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Eliminar Compra E2E" }).click();
  await expect.poll(async () => (await purchase.ref.get()).exists).toBe(false);
  await audited(uid, "gastos", purchase.id, "eliminado");
  await metric(page, "Comprometido", "$100.00");
  await page.reload();
  await page.getByRole("button", { name: /Movimientos eliminados/ }).click();
  await page.getByRole("button", { name: "Recuperar Compra E2E" }).click();
  await expect.poll(async () => (await purchase.ref.get()).exists).toBe(true);
  expect((await purchase.ref.get()).data()).toEqual(posted);
  await audited(uid, "gastos", purchase.id, "recuperado");
  await metric(page, "Saldo actual", "$1,000.00");
  await metric(page, "Comprometido", "$175.00");
});
