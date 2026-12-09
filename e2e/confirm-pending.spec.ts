import { test, expect, type Page } from "@playwright/test";
import { audited, created, login, metric, userRef } from "./fixtures";

async function purchase(page: Page, uid: string) {
  await page.getByRole("tab", { name: "Comida y Gas" }).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await page.getByLabel("Descripción", { exact: true }).fill("Confirmar compra E2E");
  await page.getByLabel("Monto", { exact: true }).fill("75");
  await page.getByLabel("Tarjeta utilizada").selectOption("card");
  await page.getByLabel("Estado de la transacción").selectOption("pendiente");
  await page.locator("form").getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await expect(page.locator('button[aria-controls="variable-movement-form-content"]')).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Contabilizar Confirmar compra E2E", exact: true })).toBeVisible();
  return (await userRef(uid).collection("gastos").get()).docs[0];
}

test("confirmación directa actualiza deuda/reservas sin liquidar pagos propios ni externos", async ({ page }) => {
  const { uid } = await login(page);
  const expense = await purchase(page, uid);
  const original = expense.data();
  const payments = [
    { id: "own-pending", concepto: "Propio pendiente", monto: 10, estadoBanco: "pendiente", origenFondos: "cuenta_gastos" },
    { id: "own-settled", concepto: "Propio debitado", monto: 20, estadoBanco: "completado", origenFondos: "cuenta_gastos" },
    { id: "external", concepto: "Externo pendiente", monto: 5, estadoBanco: "pendiente", origenFondos: "cuenta_externa" },
  ];
  for (const payment of payments) {
    const { id, ...fields } = payment;
    await userRef(uid).collection("pagosTarjeta").doc(id).set({ ...fields, tarjeta: "Visa E2E", tarjetaId: "card",
      categoria: "general", fecha: "2026-11-08", estadoTarjeta: "pendiente", creadoEn: created,
      fechaLiquidacionBanco: payment.estadoBanco === "completado" ? "2026-11-08" : null, referencia: "", notas: "" });
  }
  await metric(page, "Saldo actual", "$980.00");
  await page.getByRole("button", { name: "Contabilizar Confirmar compra E2E", exact: true }).click();
  await expect(page.getByRole("button", { name: "Contabilizar Confirmar compra E2E", exact: true })).toHaveCount(0);
  await audited(uid, "gastos", expense.id, "editado");
  const postedExpense = (await expense.ref.get()).data();
  expect(postedExpense).toEqual({ ...original, estadoTarjeta: "contabilizada", actualizadoEn: postedExpense?.actualizadoEn });
  await metric(page, "Comprometido", "$155.00");
  await metric(page, "Disponible real", "$825.00");
  for (const payment of payments) {
    const ref = userRef(uid).collection("pagosTarjeta").doc(payment.id);
    const before = (await ref.get()).data();
    await page.getByRole("button", { name: `Contabilizar ${payment.concepto}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Contabilizar ${payment.concepto}`, exact: true })).toHaveCount(0);
    await audited(uid, "pagosTarjeta", payment.id, "editado");
    const after = (await ref.get()).data();
    expect(after).toEqual({ ...before, estadoTarjeta: "contabilizada", actualizadoEn: after?.actualizadoEn });
  }
  await metric(page, "Saldo actual", "$980.00");
  await metric(page, "Comprometido", "$150.00");
  await metric(page, "Disponible real", "$830.00");
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  await expect(page.getByText("Saldo oficial total", { exact: true }).locator("../..")).toContainText("$140.00");
});

test("rechazo conserva el pendiente; reintento y doble clic generan una sola confirmación", async ({ page }) => {
  const { uid } = await login(page);
  const expense = await purchase(page, uid);
  const original = expense.data();
  const cardRef = userRef(uid).collection("tarjetasCredito").doc("card");
  const card = (await cardRef.get()).data()!;
  await cardRef.delete(); // Synthetic fixture: force reference validation to reject the write.
  const button = page.getByRole("button", { name: "Contabilizar Confirmar compra E2E", exact: true });
  await button.click();
  await expect(page.getByText("No se pudo contabilizar el movimiento. Comprueba el acceso y los datos e intenta nuevamente.", { exact: true })).toBeVisible();
  await expect(button).toBeEnabled();
  expect((await expense.ref.get()).data()).toEqual(original);
  expect((await userRef(uid).collection("historialCambios").where("documentoId", "==", expense.id).get()).size).toBe(1);
  await cardRef.set(card);
  // Two events in the same tick exercise the synchronous lock before React disables the button.
  await button.evaluate(node => {
    if (!(node instanceof HTMLButtonElement)) throw new Error("Expected the confirmation button");
    node.click(); node.click();
  });
  await expect(button).toHaveCount(0);
  await audited(uid, "gastos", expense.id, "editado");
  expect((await userRef(uid).collection("historialCambios").where("documentoId", "==", expense.id).get()).size).toBe(2);
  expect((await expense.ref.get()).get("creadoEn")).toEqual(original.creadoEn);
  await metric(page, "Saldo actual", "$1,000.00");
  await metric(page, "Comprometido", "$175.00");
});
