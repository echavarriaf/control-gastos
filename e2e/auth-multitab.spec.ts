import { expect, test, type Page } from "@playwright/test";
import { login, userRef } from "./fixtures";

const dashboard = (page: Page) => page.getByRole("tab", { name: "Comida y Gas" });
const description = (page: Page) => page.getByLabel("Descripción", { exact: true });
const google = (page: Page) => page.getByRole("button", { name: "Continuar con Google" });

async function startDraft(page: Page) {
  await dashboard(page).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await description(page).fill("Borrador privado de primera cuenta");
}
async function signOut(page: Page) {
  await page.getByRole("button", { name: "Abrir menú de usuario" }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
}

test("otra pestaña y sus recargas conservan sesión y borrador; salir cierra todas las pestañas y aísla la cuenta siguiente", async ({ page }) => {
  const { uid } = await login(page, true, false);
  await startDraft(page);
  const mirror = await page.context().newPage();
  await mirror.goto("/");
  await expect(dashboard(mirror)).toBeVisible();
  await mirror.reload();
  await expect(dashboard(mirror)).toBeVisible();
  await page.bringToFront();
  await expect(description(page)).toHaveValue("Borrador privado de primera cuenta");
  await mirror.close();
  await expect(description(page)).toHaveValue("Borrador privado de primera cuenta");

  const second = await page.context().newPage();
  await second.goto("/");
  await expect(dashboard(second)).toBeVisible();
  await signOut(second);
  await expect(google(page)).toBeVisible();
  await expect(google(second)).toBeVisible();
  await expect(description(page)).toHaveCount(0);
  await page.reload();
  await expect(google(page)).toBeVisible();

  const next = await login(second, false, false, async () => {
    await expect(page.getByRole("heading", { name: "Solicitud de acceso enviada" })).toBeVisible();
    await expect(dashboard(page)).toHaveCount(0);
  });
  expect(next.uid).not.toBe(uid);
  await page.getByRole("button", { name: /comprobar|verificar|revisar.*acceso/i }).click();
  await expect(dashboard(page)).toBeVisible();
  await dashboard(page).click();
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).click();
  await expect(description(page)).toHaveValue("");
  expect((await userRef(uid).collection("gastos").get()).empty).toBe(true);
  expect((await userRef(next.uid).collection("gastos").get()).empty).toBe(true);
});

test("renovar el token y abrir el informe conserva el borrador de la misma sesión", async ({ page }) => {
  await login(page, true, false);
  await startDraft(page);
  const mirror = await page.context().newPage();
  await mirror.goto("/");
  await expect(dashboard(mirror)).toBeVisible();
  // Make the SDK consider its cached token expired. The emulator itself keeps real time.
  await mirror.clock.setFixedTime(new Date(Date.now() + 70 * 60_000));
  const refresh = mirror.waitForResponse(response => response.url().includes("/securetoken.googleapis.com/v1/token") && response.ok());
  await mirror.getByRole("button", { name: "Historial de arrastres", exact: true }).click();
  await refresh;
  await expect(mirror.getByRole("region", { name: "Reconstrucción documentada" })).toBeVisible();
  await expect(description(page)).toHaveValue("Borrador privado de primera cuenta");
});
