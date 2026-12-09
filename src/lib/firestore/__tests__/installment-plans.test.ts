import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initializeApp, deleteApp, type App } from "firebase-admin/app";
import { getFirestore, Timestamp, type Firestore } from "firebase-admin/firestore";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { NextRequest } from "next/server";
import { installmentCard as card, payment, planData, purchase } from "@/lib/budget/__tests__/installment-fixtures";
const state = vi.hoisted(() => ({ db: null as Firestore | null, uid: "", reject: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: () => state.db, getAdminAuth: () => ({ verifyIdToken: async () => { if (state.reject) throw new Error(); return { uid: state.uid }; } }) }));
import { GET, PUT } from "@/app/api/cards/installments/route";
import { guardarPlan } from "@/lib/budget/installments/server";
let app: App, db: Firestore;
const root = () => db.doc(`users/${state.uid}`);
const request = (body?: unknown, token = true) => new NextRequest("http://localhost/api/cards/installments", { method: body ? "PUT" : "GET", headers: token ? { Authorization: "Bearer test" } : {}, ...(body ? { body: JSON.stringify(body) } : {}) });
beforeAll(() => { app = initializeApp({ projectId: "demo-presupuesto" }, `installments-${randomUUID()}`); db = getFirestore(app); state.db = db; });
beforeEach(async () => {
  state.uid = `plan-${randomUUID()}`; state.reject = false;
  await db.doc(`allowedUsers/${state.uid}`).set({ activo: true });
  await root().collection("tarjetasCredito").doc("card").set(card);
});
afterEach(async () => { await db.recursiveDelete(root()); await db.doc(`allowedUsers/${state.uid}`).delete(); });
afterAll(async () => { await db.terminate(); await deleteApp(app); });

describe("Server-owned plans, atomic audit and authorization", () => {
  it("requires a valid token and currently authorized user for reading and writing", async () => {
    expect((await GET(request(undefined, false))).status).toBe(401);
    state.reject = true; expect((await GET(request())).status).toBe(401); state.reject = false;
    await db.doc(`allowedUsers/${state.uid}`).set({ activo: false });
    expect((await GET(request())).status).toBe(403);
    expect((await PUT(request({ id: "one", revision: 0, datos: planData() }))).status).toBe(403);
  });
  it("creates source, immutable event and pointer atomically without changing any existing balance or transaction", async () => {
    await root().collection("gastos").doc("purchase").set(purchase());
    const beforeCard = (await root().collection("tarjetasCredito").doc("card").get()).data();
    const res = await PUT(request({ id: "one", revision: 0, datos: planData({ origen: "compra", gastoId: "purchase" }) }));
    expect(res.status).toBe(200);
    const stored = (await root().collection("planesCuotas").doc("one").get()).data()!;
    expect(stored.creadoEn).toBeInstanceOf(Timestamp);
    const pointer = await root().collection("auditoriaFinanciera").doc("planesCuotas").collection("documentos").doc("one").get();
    const event = await root().collection("historialCambios").doc(pointer.get("eventoId")).get();
    expect(event.data()).toMatchObject({ version: 1, actorUid: state.uid, accion: "creado", coleccion: "planesCuotas", documentoId: "one", antes: null, despues: stored });
    expect((await root().collection("tarjetasCredito").doc("card").get()).data()).toEqual(beforeCard);
    expect((await root().collection("gastos").get()).size).toBe(1);
    expect((await root().collection("pagosTarjeta").get()).size).toBe(0);
    const payload = await (await GET(request())).json(); expect(payload.planes).toHaveLength(1);
  });
  it("preserves original creation, rejects stale revisions and timestamp injection, and audits cancellation", async () => {
    const p = planData(); await guardarPlan(db, state.uid, "one", 0, p);
    const original = (await root().collection("planesCuotas").doc("one").get()).get("creadoEn");
    await guardarPlan(db, state.uid, "one", 1, { ...p, descripcion: "Corregido" });
    await expect(guardarPlan(db, state.uid, "one", 1, p)).rejects.toThrow(/otra sesión/);
    expect((await PUT(request({ id: "one", revision: 2, datos: { ...p, creadoEn: "changed" } }))).status).toBe(400);
    await guardarPlan(db, state.uid, "one", 2, { ...p, estado: "cancelado" });
    expect((await root().collection("planesCuotas").doc("one").get()).get("creadoEn")).toEqual(original);
    expect((await root().collection("historialCambios").get()).size).toBe(3);
  });
  it("rejects cross-user references and path injection and never reads the other user's financial data", async () => {
    const otro = db.doc(`users/other-${state.uid}`);
    await otro.collection("gastos").doc("foreign").set(purchase());
    expect((await PUT(request({ id: "one", revision: 0, datos: planData({ origen: "compra", gastoId: "foreign" }) }))).status).toBe(409);
    expect((await PUT(request({ id: "../foreign", revision: 0, datos: planData() }))).status).toBe(400);
    expect((await PUT(request({ id: "one", revision: 0, datos: planData({ tarjetaId: "foreign" }) }))).status).toBe(400);
    await db.recursiveDelete(otro);
  });
  it("serializes concurrent purchase financing and rolls back rejected plans with their audit records", async () => {
    await root().collection("gastos").doc("purchase").set(purchase());
    const p = planData({ origen: "compra", gastoId: "purchase", principalOriginal: 600, capitalPendienteInicial: 600, cuotas: planData().cuotas.map(c => ({ ...c, principal: 60 })) });
    const results = await Promise.allSettled([guardarPlan(db, state.uid, "a", 0, p), guardarPlan(db, state.uid, "b", 0, p)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect((await root().collection("planesCuotas").get()).size).toBe(1);
    expect((await root().collection("historialCambios").get()).size).toBe(1);
  });
  it("serializes explicit payment allocations across plans and preserves independent settlement", async () => {
    await root().collection("pagosTarjeta").doc("payment").set(payment({ origenFondos: "cuenta_externa" }));
    const p = planData({ principalOriginal: 500, capitalPendienteInicial: 500, cuotas: planData().cuotas.map(c => ({ ...c, principal: 50 })), pagosVerificados: [{ pagoId: "payment", monto: 100, fecha: "2026-11-16" }], asignaciones: [{ pagoId: "payment", cuota: 1, tipo: "cuota", principal: 50, interes: 0, comision: 0 }, { pagoId: "payment", cuota: 2, tipo: "anticipado", principal: 50, interes: 0, comision: 0 }] });
    const results = await Promise.allSettled([guardarPlan(db, state.uid, "a", 0, p), guardarPlan(db, state.uid, "b", 0, p)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect((await root().collection("pagosTarjeta").doc("payment").get()).get("estadoBanco")).toBe("pendiente");
  });
  it.each(["interes", "comision"] as const)("requires an actual posted %s charge for its payment allocation", async tipo => {
    const p = planData({ cuotas: planData().cuotas.map(c => ({ ...c, [tipo]: 5 })), pagosVerificados: [{ pagoId: "payment", monto: 105, fecha: "2026-11-16" }], asignaciones: [{ pagoId: "payment", cuota: 1, tipo: "cuota", principal: 100, interes: tipo === "interes" ? 5 : 0, comision: tipo === "comision" ? 5 : 0 }] });
    await root().collection("pagosTarjeta").doc("payment").set(payment({ monto: 105 }));
    await expect(guardarPlan(db, state.uid, "one", 0, p)).rejects.toThrow(/realmente contabilizados/);
    await root().collection("gastos").doc("fee").set(purchase({ id: "fee", monto: 5, fecha: "2026-11-16" }));
    await guardarPlan(db, state.uid, "one", 0, { ...p, cargos: [{ gastoId: "fee", tipo, monto: 5 }] });
    expect((await root().collection("gastos").get()).size).toBe(1);
    expect((await root().collection("historialCambios").get()).size).toBe(1);
  });
  it("allows sequential reconciliation of a shared payment without assuming its ordinary remainder", async () => {
    const p = planData({ principalOriginal: 500, capitalPendienteInicial: 500, cuotas: planData().cuotas.map(c => ({ ...c, principal: 50 })) });
    await guardarPlan(db, state.uid, "a", 0, p); await guardarPlan(db, state.uid, "b", 0, p);
    await root().collection("pagosTarjeta").doc("payment").set(payment());
    const reconciliado = { ...p, pagosVerificados: [{ pagoId: "payment", monto: 100, fecha: "2026-11-16" }], asignaciones: [{ pagoId: "payment", cuota: 1, tipo: "cuota", principal: 50, interes: 0, comision: 0 }] };
    await guardarPlan(db, state.uid, "a", 1, reconciliado);
    await guardarPlan(db, state.uid, "b", 1, reconciliado);
    expect((await root().collection("historialCambios").get()).size).toBe(4);
    const ref = root().collection("pagosTarjeta").doc("payment"); await ref.update({ monto: 110 });
    await expect(guardarPlan(db, state.uid, "a", 2, reconciliado)).rejects.toThrow(/distribución/);
    await guardarPlan(db, state.uid, "a", 2, { ...reconciliado, pagosVerificados: [{ pagoId: "payment", monto: 110, fecha: "2026-11-16" }] });
  });
  it("accepts an initial historical snapshot without generating past financial events", async () => {
    const p = planData({ principalOriginal: 1500, cuotasTotales: 15, cuotasCompletadasIniciales: 5, interesesPagadosIniciales: 50, cuotas: planData().cuotas.map(c => ({ ...c, numero: c.numero + 5 })) });
    await guardarPlan(db, state.uid, "one", 0, p);
    expect((await root().collection("pagosTarjeta").get()).size).toBe(0);
    expect((await root().collection("historialCambios").get()).size).toBe(1);
  });
  it("rejects allocating an unposted payment, and keeps posting reversals recoverable", async () => {
    const p = planData({ pagosVerificados: [{ pagoId: "payment", monto: 100, fecha: "2026-11-16" }], asignaciones: [{ pagoId: "payment", cuota: 1, tipo: "cuota", principal: 100, interes: 0, comision: 0 }] });
    const ref = root().collection("pagosTarjeta").doc("payment"); await ref.set(payment({ estadoTarjeta: "pendiente" }));
    await expect(guardarPlan(db, state.uid, "one", 0, p)).rejects.toThrow(/contabilizado/);
    await ref.update({ estadoTarjeta: "contabilizada" }); await guardarPlan(db, state.uid, "one", 0, p);
    await ref.update({ estadoTarjeta: "pendiente" }); await guardarPlan(db, state.uid, "one", 1, { ...p, descripcion: "Conserva referencias" });
  });
});

// No new client grants: both rollout phases continue denying direct plan writes,
// while the owner's Admin-created audit is readable and immutable.
describe.each(["firestore.rules", "firestore.transition.rules"])("Plan isolation under %s", rules => {
  let env: RulesTestEnvironment;
  beforeAll(async () => { env = await initializeTestEnvironment({ projectId: "demo-presupuesto", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync(rules, "utf8") } }); });
  afterAll(async () => { await env.cleanup(); });
  it("denies direct owner/foreign plan and control writes and history mutation", async () => {
    await guardarPlan(db, state.uid, "one", 0, planData());
    const client = env.authenticatedContext(state.uid).firestore();
    const other = env.authenticatedContext("other").firestore();
    const path = `users/${state.uid}/planesCuotas/one`;
    await assertFails(getDoc(doc(client, path)));
    await assertFails(setDoc(doc(client, path), planData()));
    await assertFails(updateDoc(doc(client, path), { descripcion: "Bypass" }));
    await assertFails(deleteDoc(doc(client, path)));
    await assertFails(getDoc(doc(other, path)));
    await assertFails(setDoc(doc(client, `users/${state.uid}/planesCuotasControl/card`), { revision: 0 }));
    const event = (await root().collection("historialCambios").get()).docs[0];
    const auditPath = `users/${state.uid}/historialCambios/${event.id}`;
    await assertSucceeds(getDoc(doc(client, auditPath)));
    await assertFails(getDoc(doc(other, auditPath)));
    await assertFails(updateDoc(doc(client, auditPath), { accion: "editado" }));
    await assertFails(deleteDoc(doc(client, auditPath)));
  });
});
