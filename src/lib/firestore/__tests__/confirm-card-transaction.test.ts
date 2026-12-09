import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, Timestamp, type DocumentData, type Firestore } from "firebase/firestore";
import { contabilizarTransaccionTarjeta } from "@/lib/budget/confirm-card-transaction";

let env: RulesTestEnvironment;
let db: Firestore;
const uid = "confirmation-owner";
const created = Timestamp.fromMillis(1000);
const source = (col = "gastos", user = uid) => doc(db, "users", user, col, "record");
const purchase = () => ({ concepto: "Compra", monto: 75, fecha: "2026-11-08", categoria: "comida",
  categoriaTarjetaId: "food", categoriaTarjetaNombre: "Comida", comentario: "Preservar",
  tarjetaId: "card", metodoPago: "tarjeta_credito", estadoTarjeta: "pendiente", creadoEn: created });
const payment = () => ({ concepto: "Pago", tarjeta: "Visa", monto: 40, fecha: "2026-11-08", categoria: "general",
  tarjetaId: "card", estadoTarjeta: "pendiente", creadoEn: created, origenFondos: "cuenta_gastos", referencia: "ref", notas: "Preservar" });
async function seed(col: string, data: DocumentData, user = uid) {
  await env.withSecurityRulesDisabled(async context => { await context.firestore().doc(`users/${user}/${col}/record`).set(data); });
}
const history = () => getDocs(collection(db, "users", uid, "historialCambios"));
async function verify(col: string, before: DocumentData) {
  const after = (await getDoc(source(col))).data()!;
  const events = await history(); expect(events.size).toBe(1);
  expect(events.docs[0].data()).toMatchObject({ actorUid: uid, accion: "editado", coleccion: col, documentoId: "record", antes: before, despues: after });
  const pointer = await getDoc(doc(db, "users", uid, "auditoriaFinanciera", col, "documentos", "record"));
  expect(pointer.data()).toEqual({ version: 1, eventoId: events.docs[0].id });
  expect(after.creadoEn).toEqual(created);
  expect(after.estadoTarjeta).toBe("contabilizada");
  return after;
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-presupuesto", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") } });
});
beforeEach(async () => {
  await env.clearFirestore();
  db = collection(env.authenticatedContext(uid).firestore(), "users").firestore;
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore();
    await admin.doc(`allowedUsers/${uid}`).set({ activo: true });
    await admin.doc(`users/${uid}/tarjetasCredito/card`).set({ nombre: "Visa" });
    await admin.doc(`users/${uid}/categoriasTarjeta/food`).set({ nombre: "Comida", activa: true,
      categoriaPresupuesto: "comida", requiereComentario: false, esSistema: false, orden: 10,
      creadoEn: created, actualizadoEn: created });
  });
});
afterAll(async () => { await env.cleanup(); });

describe("Atomic confirmation under definitive audit rules", () => {
  it("preserves current fields and creation, writes source/event/pointer once, and is idempotent", async () => {
    const before = { ...purchase(), monto: 91.27, comentario: "Última edición" };
    await seed("gastos", before);
    expect(await contabilizarTransaccionTarjeta(source())).toBe(true);
    const after = await verify("gastos", before);
    expect(after).toEqual({ ...before, estadoTarjeta: "contabilizada", actualizadoEn: after.actualizadoEn });
    expect(await contabilizarTransaccionTarjeta(source())).toBe(false);
    expect((await getDoc(source())).data()).toEqual(after);
    expect((await history()).size).toBe(1);
  });
  it("two concurrent confirmations create only one immutable event", async () => {
    await seed("gastos", purchase());
    const results = await Promise.all([contabilizarTransaccionTarjeta(source()), contabilizarTransaccionTarjeta(source())]);
    expect(results.sort()).toEqual([false, true]);
    await verify("gastos", purchase());
  });
  it.each(["pendiente", "completado"] as const)("keeps independent bank %s and external origin unchanged", async estadoBanco => {
    const before = { ...payment(), origenFondos: "cuenta_externa", estadoBanco,
      fechaLiquidacionBanco: estadoBanco === "completado" ? "2026-11-06" : null };
    await seed("pagosTarjeta", before);
    await contabilizarTransaccionTarjeta(source("pagosTarjeta"));
    const after = await verify("pagosTarjeta", before);
    expect(after).toEqual({ ...before, estadoTarjeta: "contabilizada", actualizadoEn: after.actualizadoEn });
  });
  it("preserves legacy bank-pending inference instead of silently withdrawing cash", async () => {
    const before = payment(); await seed("pagosTarjeta", before);
    await contabilizarTransaccionTarjeta(source("pagosTarjeta"));
    expect(await verify("pagosTarjeta", before)).toMatchObject({ estadoBanco: "pendiente", fechaLiquidacionBanco: null });
  });
  it("does not reinterpret legacy posted state or invent a past event", async () => {
    const { estadoTarjeta: _state, ...before } = purchase();
    void _state;
    await seed("gastos", before);
    expect(await contabilizarTransaccionTarjeta(source())).toBe(false);
    expect((await getDoc(source())).data()).toEqual(before);
    expect((await history()).size).toBe(0);
  });
  it("rejects deleted records, non-card purchases and unsupported collections without changes", async () => {
    await expect(contabilizarTransaccionTarjeta(source())).rejects.toThrow("ya no existe");
    const debit = { ...purchase(), metodoPago: "debito", tarjetaId: null };
    await seed("gastos", debit);
    await expect(contabilizarTransaccionTarjeta(source())).rejects.toThrow("ya no corresponde");
    await expect(contabilizarTransaccionTarjeta(source("pagosFijos"))).rejects.toThrow("no es una transacción");
    expect((await getDoc(source())).data()).toEqual(debit);
    expect((await history()).size).toBe(0);
  });
  it("rejects cross-user access and invalid card references without a partial event or state", async () => {
    await seed("gastos", purchase(), "other");
    await expect(contabilizarTransaccionTarjeta(source("gastos", "other"))).rejects.toMatchObject({ code: "permission-denied" });
    const before = { ...purchase(), tarjetaId: "missing" }; await seed("gastos", before);
    await expect(contabilizarTransaccionTarjeta(source())).rejects.toMatchObject({ code: "permission-denied" });
    expect((await getDoc(source())).data()).toEqual(before);
    expect((await history()).size).toBe(0);
  });
});
