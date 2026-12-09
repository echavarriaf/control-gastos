import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initializeApp, deleteApp, type App } from "firebase-admin/app";
import { getFirestore, Timestamp, type Firestore } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
const state = vi.hoisted(() => ({ uid: "", db: null as Firestore | null, reject: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: () => state.db, getAdminAuth: () => ({ verifyIdToken: async () => { if (state.reject) throw new Error(); return { uid: state.uid }; } }) }));
import { GET } from "@/app/api/reports/carry-over/route";
import { cargarHistorialArrastres } from "@/lib/reports/carry-over-server";
import { validarOpcionesArrastres } from "@/lib/reports/carry-over-report";
import { escribirCambioFinancieroServidor } from "@/lib/history/server";
let app: App, db: Firestore;
const limites = { comida: { mensual: 200, quincenal: 100 }, gas: { mensual: 100, quincenal: 50 } };
const root = () => db.doc(`users/${state.uid}`);
const options = validarOpcionesArrastres(new URLSearchParams("desde=2026-10-01&hasta=2026-11-30&categoria=comida&zonaHoraria=UTC"));
const now = "2026-12-02T12:00:00.000Z";
const request = (query = "desde=2026-10-01&hasta=2026-11-30&categoria=comida&zonaHoraria=UTC", token = true) => new NextRequest(`http://localhost/api/reports/carry-over?${query}`, { headers: token ? { Authorization: "Bearer synthetic" } : {} });
async function config() {
  const datos = { limites, actualizadoEn: "2026-09-01T12:00:00.000Z" };
  await root().collection("configuracion").doc("presupuestoFelo").set(datos);
  await root().collection("historialCambios").doc("config-created").set({ version: 1, actorUid: state.uid, coleccion: "configuracion", documentoId: "presupuestoFelo", accion: "creado", fecha: Timestamp.fromDate(new Date(datos.actualizadoEn)), antes: null, despues: datos });
  await root().collection("auditoriaFinanciera").doc("configuracion").collection("documentos").doc("presupuestoFelo").set({ version: 1, eventoId: "config-created" });
}
beforeAll(() => { app = initializeApp({ projectId: "demo-presupuesto" }, `carry-report-${randomUUID()}`); db = getFirestore(app); state.db = db; });
beforeEach(async () => { state.uid = `carry-report-${randomUUID()}`; state.reject = false; await db.doc(`allowedUsers/${state.uid}`).set({ activo: true }); });
afterEach(async () => { await db.recursiveDelete(root()); await db.doc(`allowedUsers/${state.uid}`).delete(); });
afterAll(async () => { await db.terminate(); await deleteApp(app); });

describe("Read-only carry-over API with real emulated storage", () => {
  it("requires a valid token and current owner authorization", async () => {
    expect((await GET(request(undefined, false))).status).toBe(401);
    state.reject = true; expect((await GET(request())).status).toBe(401); state.reject = false;
    await db.doc(`allowedUsers/${state.uid}`).update({ activo: false });
    expect((await GET(request())).status).toBe(403);
  });
  it("reuses audited budgets and all prior context without writing financial sources, events or pointers", async () => {
    await config();
    await root().collection("gastos").doc("a").set({ fecha: "2026-10-01", monto: 300, categoria: "comida" });
    const sourceBefore = (await root().collection("configuracion").doc("presupuestoFelo").get()).data();
    const historyBefore = (await root().collection("historialCambios").get()).docs.map(d => d.data());
    const r = await cargarHistorialArrastres(db, state.uid, { ...options, desde: "2026-11-01" }, now);
    expect(r.periodos[0].detalles[0]).toMatchObject({ arrastreEntrante: -100, generado: 100, arrastreSaliente: 0 });
    expect((await root().collection("configuracion").doc("presupuestoFelo").get()).data()).toEqual(sourceBefore);
    expect((await root().collection("historialCambios").get()).docs.map(d => d.data())).toEqual(historyBefore);
    expect((await root().collection("gastos").get()).size).toBe(1);
    expect((await root().collection("pagosTarjeta").get()).size).toBe(0);
    const response = await GET(request()); expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("does not expose another user's expenses or configuration and rejects user path filters", async () => {
    await config(); const other = db.doc(`users/other-${state.uid}`);
    await other.collection("gastos").doc("private").set({ fecha: "2026-10-01", monto: 90000, categoria: "comida" });
    const r = await cargarHistorialArrastres(db, state.uid, options, now);
    expect(r.periodos.every(p => p.detalles[0].gasto === 0)).toBe(true);
    expect((await GET(request("desde=2026-10-01&hasta=2026-11-01&uid=other"))).status).toBe(400);
    await db.recursiveDelete(other);
  });
  it("marks legacy limits unavailable and calculates estimates only on explicit opt-in", async () => {
    await root().collection("configuracion").doc("presupuestoFelo").set({ limites });
    const r = await cargarHistorialArrastres(db, state.uid, options, now);
    expect(r.periodos.every(p => p.detalles[0].calidad === "no_disponible")).toBe(true);
    const e = await cargarHistorialArrastres(db, state.uid, { ...options, estimaciones: true }, now);
    expect(e.estimados.periodos).toBe(4); expect(e.reconstruidos.periodos).toBe(0);
  });
  it("does not backfill incomplete audit history or trust an externally changed source", async () => {
    await config();
    await root().collection("configuracion").doc("presupuestoFelo").update({ "limites.comida.quincenal": 150 });
    const r = await cargarHistorialArrastres(db, state.uid, options, now);
    expect(r.reconstruidos.periodos).toBe(0); expect(r.periodos[0].detalles[0].presupuestoOriginal).toBeNull();
  });
  it("reads all pages without truncating the financial history and normalizes native timestamps", async () => {
    await config();
    for (let offset = 0; offset < 510; offset += 250) {
      const batch = db.batch();
      for (let i = offset; i < Math.min(offset + 250, 510); i++) batch.set(root().collection("gastos").doc(`expense-${i}`), { fecha: Timestamp.fromDate(new Date("2026-10-01T12:00:00Z")), monto: "1", categoria: "transporte" });
      await batch.commit();
    }
    const r = await cargarHistorialArrastres(db, state.uid, { ...options, categoria: "gas" }, now);
    expect(r.periodos[0].detalles[0]).toMatchObject({ gasto: 510, generado: -460, arrastreSaliente: -460 });
  });
  it("reflects source edits, audited deletion and restoration exactly once without changing existing audit events", async () => {
    await config(); const ref = root().collection("gastos").doc("expense");
    const original = { fecha: "2026-10-01", monto: 120, categoria: "comida", creadoEn: Timestamp.fromDate(new Date("2026-10-01T12:00:00Z")) };
    await db.runTransaction(async tx => { escribirCambioFinancieroServidor(tx, db, state.uid, "gastos", "expense", null, original, "creado"); });
    const eventBefore = (await root().collection("historialCambios").get()).docs.map(d => ({ id: d.id, data: d.data() }));
    expect((await cargarHistorialArrastres(db, state.uid, options, now)).periodos[0].detalles[0].generado).toBe(-20);
    await db.runTransaction(async tx => { const antes = (await tx.get(ref)).data()!; escribirCambioFinancieroServidor(tx, db, state.uid, "gastos", "expense", antes, null, "eliminado"); });
    expect((await cargarHistorialArrastres(db, state.uid, options, now)).periodos[0].detalles[0].generado).toBe(100);
    await db.runTransaction(async tx => { escribirCambioFinancieroServidor(tx, db, state.uid, "gastos", "expense", null, original, "recuperado"); });
    expect((await cargarHistorialArrastres(db, state.uid, options, now)).periodos[0].detalles[0].generado).toBe(-20);
    for (const e of eventBefore) expect((await root().collection("historialCambios").doc(e.id).get()).data()).toEqual(e.data);
    expect((await ref.get()).get("creadoEn")).toEqual(original.creadoEn);
  });
});
