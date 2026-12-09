import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const app = initializeApp({ projectId: "demo-presupuesto-e2e" }, "e2e-fixtures");
export const db = getFirestore(app);
export const day = "2026-11-08";
export const created = Timestamp.fromDate(new Date("2026-11-01T12:00:00Z"));
export const userRef = (uid: string) => db.doc(`users/${uid}`);

/** Direct Admin writes are synthetic setup only, never claimed as audited application actions. */
async function seed(uid: string) {
  const root = userRef(uid);
  await root.collection("cuentas").doc("cuenta-gastos").set({ nombre: "Banco E2E", saldoInicial: 1000, activa: true,
    fechaSaldoInicial: "2026-11-01", ingresosIncluidosEnSaldoInicial: [], gastosIncluidosEnSaldoInicial: [],
    pagosFijosIncluidosEnSaldoInicial: [], pagosTarjetaIncluidosEnSaldoInicial: [], movimientosManualesIncluidosEnSaldoInicial: [],
    creadoEn: created, actualizadoEn: created });
  await root.collection("tarjetasCredito").doc("card").set({ nombre: "Visa E2E", ultimosCuatro: "1234",
    saldoInicial: 100, fechaSaldoInicial: "2026-11-01", diaCorte: 10, diaPago: 20, activa: true,
    estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 2000, notas: "", creadoEn: created, actualizadoEn: created });
}

export async function login(page: Page, withData = true, fixedClock = true, beforeApproval?: () => Promise<void>) {
  // Auth Emulator loads optional Material styling from a CDN. Its auth script is local
  // and handles absent Material JS; block only presentation CDNs for reproducible tests.
  await page.context().route(/^https:\/\/(unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//, route => route.abort());
  if (fixedClock) await page.clock.setFixedTime(new Date("2026-11-08T17:00:00Z"));
  await page.goto("/");
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: /Google/ }).click();
  const popup = await popupPromise;
  // The emulator's account picker must finish loading before its first interaction.
  await popup.waitForLoadState("networkidle");
  await popup.getByText("Add new account", { exact: true }).click();
  const email = `e2e-${randomUUID()}@example.test`;
  await popup.locator("#email-input").fill(email);
  await popup.getByRole("button", { name: /Sign in/i }).click();
  await expect(page.getByRole("heading", { name: "Solicitud de acceso enviada" })).toBeVisible();
  const user = await getAuth(app).getUserByEmail(email);
  await expect.poll(async () => (await db.doc(`accessRequests/${user.uid}`).get()).exists).toBe(true);
  await beforeApproval?.();
  if (withData) await seed(user.uid);
  await db.doc(`allowedUsers/${user.uid}`).set({ activo: true, rol: "usuario", email, nombre: "Usuario E2E" });
  const accountRequest = page.waitForRequest(request => request.url().includes("/api/account/expense")
    && Boolean(request.headers().authorization));
  await page.getByRole("button", { name: /comprobar|verificar|revisar.*acceso/i }).click();
  const token = (await accountRequest).headers().authorization;
  await expect(page.getByRole("tab", { name: "Comida y Gas" })).toBeVisible();
  return { uid: user.uid, token };
}

export async function metric(page: Page, label: string, amount: string) {
  const caption = page.getByText(label, { exact: true }).first();
  await expect(caption.locator(label === "Disponible real" ? "../.." : "..")).toContainText(amount);
}

export async function audited(uid: string, collection: string, id: string, action: string) {
  const source = await userRef(uid).collection(collection).doc(id).get();
  const pointer = await userRef(uid).collection("auditoriaFinanciera").doc(collection).collection("documentos").doc(id).get();
  const event = await userRef(uid).collection("historialCambios").doc(pointer.get("eventoId")).get();
  expect(pointer.get("version")).toBe(1);
  expect(event.data()).toMatchObject({ actorUid: uid, coleccion: collection, documentoId: id, accion: action, version: 1 });
  if (action !== "eliminado") expect(event.get("despues")).toEqual(source.data());
  else { expect(source.exists).toBe(false); expect(event.get("despues")).toBeNull(); }
  return event;
}
