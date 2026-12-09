import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, Timestamp, updateDoc } from "firebase/firestore";

let env: RulesTestEnvironment;
const uid = "payment-origin-owner";
function base() {
  return { concepto: "Pago", tarjeta: "Tarjeta", monto: 100, categoria: "general", fecha: "2026-10-20T12:00:00Z",
    tarjetaId: "card", estadoTarjeta: "contabilizada", referencia: "", notas: "", creadoEn: Timestamp.now() };
}
function ref(user = uid) { return doc(env.authenticatedContext(user).firestore(), "users", uid, "pagosTarjeta", "payment"); }
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-presupuesto", firestore: {
    host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.transition.rules", "utf8"),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "allowedUsers", uid), { activo: true });
    await setDoc(doc(db, "allowedUsers", "other"), { activo: true });
    await setDoc(doc(db, "users", uid, "tarjetasCredito", "card"), { nombre: "Tarjeta" });
    await setDoc(doc(db, "users", "other", "tarjetasCredito", "foreign-card"), { nombre: "Otra tarjeta" });
  });
});
afterAll(async () => { await env.cleanup(); });

describe("Card payment origin rules", () => {
  it.each(["cuenta_gastos", "cuenta_externa"])("accepts and persists %s", async origenFondos => {
    await assertSucceeds(setDoc(ref(), { ...base(), origenFondos }));
    expect((await getDoc(ref())).data()?.origenFondos).toBe(origenFondos);
  });
  it("keeps historical payments without an origin readable and editable", async () => {
    await assertSucceeds(setDoc(ref(), base()));
    await assertSucceeds(updateDoc(ref(), { monto: 50, actualizadoEn: Timestamp.now() }));
    expect((await getDoc(ref())).data()?.monto).toBe(50);
  });
  it("allows selecting or changing the source on an existing payment", async () => {
    await setDoc(ref(), base());
    await assertSucceeds(updateDoc(ref(), { origenFondos: "cuenta_externa", actualizadoEn: Timestamp.now() }));
    await assertSucceeds(updateDoc(ref(), { origenFondos: "cuenta_gastos", actualizadoEn: Timestamp.now() }));
  });
  it.each([null, "", "external", "other-user-account", 12, {}, []])("rejects invalid origin %j on creation and update", async origenFondos => {
    await assertFails(setDoc(ref(), { ...base(), origenFondos }));
    await setDoc(ref(), base());
    await assertFails(updateDoc(ref(), { origenFondos, actualizadoEn: Timestamp.now() }));
  });
  it("does not allow another authorized user to modify the payment", async () => {
    await setDoc(ref(), base());
    await assertFails(updateDoc(ref("other"), { origenFondos: "cuenta_externa", actualizadoEn: Timestamp.now() }));
  });
  it("does not allow an external payment to reference someone else's card", async () => {
    await assertFails(setDoc(ref(), { ...base(), origenFondos: "cuenta_externa", tarjetaId: "foreign-card" }));
  });
});

describe("Independent bank settlement schema", () => {
  it.each([
    ["pendiente", "pendiente"], ["pendiente", "completado"],
    ["contabilizada", "pendiente"], ["contabilizada", "completado"],
  ])("accepts card %s / bank %s on creation and independent editing", async (estadoTarjeta, estadoBanco) => {
    const datos = { ...base(), estadoTarjeta, estadoBanco, fechaLiquidacionBanco: estadoBanco === "completado" ? "2026-10-22" : null };
    await assertSucceeds(setDoc(ref(), datos));
    const next = estadoTarjeta === "pendiente" ? "contabilizada" : "pendiente";
    await assertSucceeds(updateDoc(ref(), { estadoTarjeta: next, actualizadoEn: Timestamp.now() }));
    expect((await getDoc(ref())).data()).toMatchObject({ estadoTarjeta: next, estadoBanco, fechaLiquidacionBanco: datos.fechaLiquidacionBanco });
  });
  it.each([
    { estadoBanco: "other", fechaLiquidacionBanco: null }, { estadoBanco: null, fechaLiquidacionBanco: null },
    { estadoBanco: "completado", fechaLiquidacionBanco: null }, { estadoBanco: "completado", fechaLiquidacionBanco: "2026-02-30" },
    { estadoBanco: "pendiente", fechaLiquidacionBanco: "2026-10-22" }, { estadoBanco: "pendiente" },
    { fechaLiquidacionBanco: "2026-10-22" },
  ])("rejects invalid or incomplete bank state %j", async campos => {
    await assertFails(setDoc(ref(), { ...base(), ...campos }));
    await setDoc(ref(), base());
    await assertFails(updateDoc(ref(), { ...campos, actualizadoEn: Timestamp.now() }));
    expect((await getDoc(ref())).data()).not.toHaveProperty("estadoBanco");
  });
});

describe("Predeployment compatibility with clients without bank fields", () => {
  it.each([
    ["pendiente", undefined], ["contabilizada", undefined],
    ["pendiente", "cuenta_gastos"], ["contabilizada", "cuenta_gastos"],
    ["pendiente", "cuenta_externa"], ["contabilizada", "cuenta_externa"],
  ])("allows old create/update payloads: issuer %s, origin %s", async (estadoTarjeta, origenFondos) => {
    const datos = { ...base(), estadoTarjeta, ...(origenFondos ? { origenFondos } : {}) };
    await assertSucceeds(setDoc(ref(), datos));
    const creadoEn = (await getDoc(ref())).data()!.creadoEn;
    await assertSucceeds(updateDoc(ref(), { monto: 75, estadoTarjeta: estadoTarjeta === "pendiente" ? "contabilizada" : "pendiente", actualizadoEn: Timestamp.now() }));
    const stored = (await getDoc(ref())).data()!;
    expect(stored.monto).toBe(75);
    expect(stored.creadoEn).toEqual(creadoEn);
    expect(stored).not.toHaveProperty("estadoBanco");
    expect(stored).not.toHaveProperty("fechaLiquidacionBanco");
  });
  it.each(["pendiente", "completado"])("preserves explicit bank %s during an old-client issuer-only update", async estadoBanco => {
    const fechaLiquidacionBanco = estadoBanco === "completado" ? "2026-10-22" : null;
    await setDoc(ref(), { ...base(), estadoBanco, fechaLiquidacionBanco });
    await assertSucceeds(updateDoc(ref(), { monto: 75, estadoTarjeta: "pendiente", actualizadoEn: Timestamp.now() }));
    expect((await getDoc(ref())).data()).toMatchObject({ monto: 75, estadoTarjeta: "pendiente", estadoBanco, fechaLiquidacionBanco });
  });
  it("reads historical documents without either state and accepts the previous normalized update payload", async () => {
    const { estadoTarjeta: _estado, ...historico } = base();
    void _estado;
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), "users", uid, "pagosTarjeta", "payment"), historico);
    });
    expect((await assertSucceeds(getDoc(ref()))).data()).not.toHaveProperty("estadoTarjeta");
    await assertSucceeds(updateDoc(ref(), { monto: 75, estadoTarjeta: "contabilizada", actualizadoEn: Timestamp.now() }));
    expect((await getDoc(ref())).data()).toMatchObject({ monto: 75, estadoTarjeta: "contabilizada", creadoEn: historico.creadoEn });
    expect((await getDoc(ref())).data()).not.toHaveProperty("estadoBanco");
  });
});
