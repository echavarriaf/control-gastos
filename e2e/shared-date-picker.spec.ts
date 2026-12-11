import { test, expect, type Locator } from "@playwright/test";
import { audited, login, metric, userRef } from "./fixtures";

async function abrir(input: Locator) {
  await input.locator("..").getByRole("button", { name: "Abrir calendario", exact: true }).click();
}

test("estrategia de pago: altura, foco y sincronización en escritorio y móvil", async ({ page }) => {
  await login(page);
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  await page.getByRole("button", { name: "Administrar", exact: true }).click();
  await page.getByRole("button", { name: "Agregar tarjeta", exact: true }).click();
  const selector = page.getByLabel(/^Estrategia de pago/);
  const name = page.getByPlaceholder("Nombre de la tarjeta");
  const styles = (field: Locator) => field.evaluate(element => {
    const css = getComputedStyle(element);
    return { height: element.getBoundingClientRect().height, border: css.border, radius: css.borderRadius, font: css.fontSize, left: css.paddingLeft };
  });
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const textField = await styles(name);
    expect(textField.height).toBe(48);
    expect(await styles(selector)).toEqual(textField);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await selector.focus();
  await expect(selector).toBeFocused();
  await expect.poll(async () => (await styles(selector)).border).not.toBe((await styles(name)).border);
  await selector.selectOption("pago_objetivo");
  await expect(page.getByLabel(/^Pago objetivo/)).toBeVisible();
  await page.getByRole("button", { name: /Saldo completo/ }).click();
  await expect(selector).toHaveValue("saldo_completo");
});

test("calendario compartido: teclado, mes/año, Hoy, entrada manual y fecha financiera auditada", async ({ page }) => {
  const { uid } = await login(page);
  await page.getByRole("tab", { name: "Comida y Gas", exact: true }).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  const date = page.locator("#movimiento-fecha");
  await abrir(date);
  const calendar = page.getByRole("dialog", { name: "Seleccionar fecha", exact: true });
  await expect(calendar).toBeVisible();
  const box = (await calendar.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(320); expect(box.width).toBeLessThanOrEqual(360);
  await calendar.screenshot({ path: test.info().outputPath("calendar-desktop.png") });
  const today = calendar.getByRole("button", { name: "domingo, 8 de noviembre de 2026", exact: true });
  const target = (await today.boundingBox())!; expect(target.width).toBeGreaterThanOrEqual(43); expect(target.height).toBeGreaterThanOrEqual(44);
  await expect(today).toBeFocused(); await expect(today).toHaveAttribute("aria-current", "date");
  await today.press("ArrowRight");
  await expect(calendar.getByRole("button", { name: "lunes, 9 de noviembre de 2026", exact: true })).toBeFocused();
  await page.keyboard.press("End"); await page.keyboard.press("PageUp");
  await expect(calendar.getByRole("button", { name: "jueves, 15 de octubre de 2026", exact: true })).toBeFocused();
  await page.keyboard.press("Shift+PageDown");
  await expect(calendar.getByRole("grid")).toHaveAttribute("aria-label", "Octubre de 2027");
  await calendar.getByLabel("Mes", { exact: true }).selectOption("2");
  await calendar.getByLabel("Año", { exact: true }).fill("2028"); await calendar.getByLabel("Año", { exact: true }).press("Enter");
  await calendar.getByRole("button", { name: "martes, 29 de febrero de 2028", exact: true }).click();
  await expect(date).toHaveValue("2028-02-29");
  await expect(calendar).toHaveCount(0);
  await expect(date.locator("..").getByRole("button")).toBeFocused();
  await date.fill("2026-11-07");
  await date.focus(); await date.press("Alt+ArrowDown");
  await expect(calendar).toBeVisible(); await calendar.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(date).toHaveValue("2026-11-08");
  expect((await userRef(uid).collection("gastos").get()).size).toBe(0);
  await page.getByLabel("Descripción", { exact: true }).fill("Fecha de calendario E2E");
  await page.getByLabel("Monto", { exact: true }).fill("10");
  await page.locator("form").getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await expect.poll(async () => (await userRef(uid).collection("gastos").get()).size).toBe(1);
  const gasto = (await userRef(uid).collection("gastos").get()).docs[0];
  expect(gasto.get("fecha").slice(0, 10)).toBe("2026-11-08");
  await audited(uid, "gastos", gasto.id, "creado");
  await metric(page, "Saldo actual", "$1,000.00");
});

test("límites bancarios, borrado opcional y calendario móvil de financiamiento sin overflow", async ({ page }) => {
  await login(page);
  await page.getByText("Conciliar con el banco", { exact: true }).click();
  const date = page.getByLabel("Fecha del saldo", { exact: true });
  await abrir(date);
  const calendar = page.getByRole("dialog", { name: "Seleccionar fecha", exact: true });
  await expect(calendar.getByRole("button", { name: "sábado, 31 de octubre de 2026", exact: true })).toBeDisabled();
  await expect(calendar.getByRole("button", { name: "lunes, 9 de noviembre de 2026", exact: true })).toBeDisabled();
  await page.mouse.click(1, 1);
  await expect(calendar).toHaveCount(0);
  await abrir(date);
  await page.keyboard.press("Escape");
  await expect(date.locator("..").getByRole("button")).toBeFocused();
  await page.getByRole("tab", { name: "Tarjetas", exact: true }).click();
  await page.getByRole("button", { name: "Crear plan", exact: true }).click();
  const form = page.getByRole("form", { name: "Editar plan de cuotas" });
  await page.setViewportSize({ width: 390, height: 844 });
  const inicio = form.getByLabel("Inicio del plan");
  await abrir(inicio);
  await page.screenshot({ path: test.info().outputPath("calendar-mobile.png") });
  const bounds = (await calendar.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => { const r = (await calendar.boundingBox())!; return r.x >= 0 && r.y >= 0 && r.x + r.width <= 320 && r.y + r.height <= 568; }).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await calendar.getByRole("button", { name: "Borrar fecha", exact: true }).click();
  await expect(inicio).toHaveValue("");
  await inicio.fill("2026-11-08");
  await abrir(form.getByLabel("Primer vencimiento"));
  await calendar.getByRole("button", { name: "Mes siguiente", exact: true }).click();
  await calendar.getByRole("button", { name: "domingo, 20 de diciembre de 2026", exact: true }).click();
  await expect(form.getByLabel("Primer vencimiento")).toHaveValue("2026-12-20");
  await form.getByLabel("Principal original de la porción financiada").fill("100");
  await form.getByLabel("Capital pendiente en la fotografía inicial").fill("100");
  await form.getByRole("button", { name: "Simular calendario", exact: true }).click();
  const vencimiento = form.getByLabel("Vencimiento", { exact: true });
  await abrir(vencimiento); await calendar.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(vencimiento).toHaveValue("2026-11-08");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Escape cierra solo el calendario dentro de un modal y devuelve el foco", async ({ page }) => {
  const { uid } = await login(page);
  await userRef(uid).collection("compromisosFijos").doc("calendar-fixed").set({ descripcion: "Calendario en modal E2E", monto: 20, diaVencimiento: 10, quincenaPresupuestaria: 1, prioridad: 1, metodoPagoPreferido: "transferencia", tarjetaId: null, activo: true });
  await page.getByRole("tab", { name: "Gastos fijos", exact: true }).click();
  await page.getByRole("button", { name: /Calendario en modal E2E/ }).click();
  await page.getByRole("button", { name: "Registrar pago o transferencia", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Calendario en modal E2E", exact: true });
  await expect(modal).toBeVisible();
  await abrir(page.locator("#pago-fijo-fecha"));
  const calendar = page.getByRole("dialog", { name: "Seleccionar fecha", exact: true });
  await expect(calendar).toBeVisible();
  await page.keyboard.press("Tab");
  const focusInDialog = await calendar.evaluate(el => el.contains(document.activeElement)); expect(focusInDialog).toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await calendar.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(calendar).toHaveCount(0); await expect(modal).toBeVisible();
  await expect(page.locator("#pago-fijo-fecha").locator("..").getByRole("button", { name: "Abrir calendario", exact: true })).toBeFocused();
  expect((await userRef(uid).collection("pagosFijos").get()).size).toBe(0);
});
