import { planData } from "@/lib/budget/__tests__/installment-fixtures";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { FidMulticastMessage } from "firebase-admin/messaging";

const state = vi.hoisted(() => ({ db: null as Firestore | null, send: vi.fn() }));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: () => {
    if (!state.db) throw new Error("Missing emulator");
    return state.db;
  },
  getAdminMessaging: () => ({ sendEachForMulticast: state.send }),
}));
import { evaluarAlertasUsuario } from "@/lib/push/evaluate-user-alerts";

let app: App;
let db: Firestore;
let uid: string;
const now = new Date("2026-10-20T12:00:00.000Z");
function success(message: FidMulticastMessage) {
  return Promise.resolve({ successCount: message.fids.length, failureCount: 0,
    responses: message.fids.map(() => ({ success: true, messageId: "test-message" })),
  });
}
async function device(fid = "test-device") {
  await db.doc(`users/${uid}/notificationDevices/${encodeURIComponent(fid)}`).set({ activo: true, installationId: fid });
}
async function spending() {
  await db.doc(`users/${uid}/configuracion/presupuestoFelo`).set({ limites: {
    comida: { mensual: 100, quincenal: 100 }, gas: { mensual: 100, quincenal: 100 },
  } });
  await db.doc(`users/${uid}/gastos/food`).set({ categoria: "comida", monto: 95, fecha: now.toISOString() });
}
async function card() {
  await db.doc(`users/${uid}/tarjetasCredito/card`).set({ nombre: "Tarjeta test", ultimosCuatro: "1234",
    saldoInicial: 100, fechaSaldoInicial: "2026-10-01", diaCorte: 25, activa: true,
  });
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("These tests require the Firestore emulator");
  app = initializeApp({ projectId: "demo-presupuesto" }, `push-tests-${randomUUID()}`);
  db = getFirestore(app); state.db = db;
});
beforeEach(() => { uid = `push-test-${randomUUID()}`; state.send.mockReset().mockImplementation(success); });
afterEach(async () => { vi.restoreAllMocks(); await db.recursiveDelete(db.doc(`users/${uid}`)); });
afterAll(async () => { await db.terminate(); await deleteApp(app); });

describe("Push evaluation with emulated storage and simulated messaging", () => {
  it("returns no alerts for an empty budget", async () => {
    const result = await evaluarAlertasUsuario(uid, now);
    expect(result).toMatchObject({ periodo: "2026-10", quincena: 2, evaluadas: 4, alertas: 0, enviadas: 0 });
    expect(state.send).not.toHaveBeenCalled();
  });

  it("delivers monthly and quincenal alerts and deduplicates a second evaluation", async () => {
    await spending(); await device();
    const result = await evaluarAlertasUsuario(uid, now);
    expect(result).toMatchObject({ alertasPresupuesto: 2, alertasTarjetas: 0, enviadas: 2, fallidas: 0 });
    expect(state.send).toHaveBeenCalledTimes(2);
    const messages = state.send.mock.calls.map(([message]) => message);
    expect(messages.map(message => message.data.alcance).sort()).toEqual(["mensual", "quincenal"]);
    expect(messages[0]).toMatchObject({ fids: ["test-device"], data: { nivel: "90", saldo: "95.00", tipo: "presupuesto", url: "/" } });
    const repeated = await evaluarAlertasUsuario(uid, now);
    expect(repeated.alertas).toBe(0);
    expect(state.send).toHaveBeenCalledTimes(2);
  });

  it("leaves alerts retryable when no device exists", async () => {
    await spending();
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ alertas: 2, enviadas: 0, dispositivos: 0 });
    const pending = await db.collection(`users/${uid}/notificationAlertStates`).get();
    expect(pending.docs.every(document => document.data().deliveryPending === true)).toBe(true);
    await device();
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ alertas: 2, enviadas: 2 });
  });

  it("releases a failed delivery for a later successful retry", async () => {
    await spending(); await device();
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.send.mockRejectedValue(new Error("simulated FCM failure"));
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ enviadas: 0, fallidas: 2 });
    state.send.mockImplementation(success);
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ alertas: 2, enviadas: 2, fallidas: 0 });
  });

  it("deactivates an invalid installation without sending any real notification", async () => {
    await spending(); await device("invalid/device");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    state.send.mockResolvedValue({ successCount: 0, failureCount: 1,
      responses: [{ success: false, error: { code: "messaging/registration-token-not-registered", message: "invalid" } }],
    });
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ enviadas: 0, fallidas: 2 });
    expect((await db.doc(`users/${uid}/notificationDevices/invalid%2Fdevice`).get()).data()).toMatchObject({ activo: false });
  });

  it("prepares the principal card payment in its five-day window", async () => {
    await card(); await device();
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ alertasTarjetas: 1, enviadas: 1 });
    expect(state.send.mock.calls[0][0]).toMatchObject({ data: {
      tipo: "tarjeta", clase: "principal", monto: "100.00", fechaCorteISO: "2026-10-25", estadoVentana: "pagar_ahora",
    } });
  });

  it("does not prepare card payments outside their payment window", async () => {
    await card(); await device();
    expect(await evaluarAlertasUsuario(uid, new Date("2026-10-15T12:00:00Z"))).toMatchObject({ alertasTarjetas: 0, enviadas: 0 });
    expect(state.send).not.toHaveBeenCalled();
  });

  it("keeps third-paycheck spending in the current calendar month despite salary configuration", async () => {
    await db.doc(`users/${uid}/configuracion/ingresoPrincipal`).set({ descripcion: "Salario", montoEstimado: 1000,
      fuente: "salario", frecuencia: "cada_2_semanas", fechaAncla: "2026-10-02", intervaloDias: 14, activa: true, notas: "" });
    await db.doc(`users/${uid}/configuracion/presupuestoFelo`).set({ limites: {
      comida: { mensual: 100, quincenal: 100 }, gas: { mensual: 100, quincenal: 100 },
    } });
    await db.doc(`users/${uid}/gastos/third-paycheck`).set({ categoria: "comida", monto: 95, fecha: "2026-10-30" });
    await device();
    expect(await evaluarAlertasUsuario(uid, new Date("2026-10-30T12:00:00Z")))
      .toMatchObject({ periodo: "2026-10", quincena: 2, alertasPresupuesto: 2 });
    expect(state.send.mock.calls.map(([message]) => message.data.tag).sort())
      .toEqual(["2026-10_comida_mensual_90", "2026-10_comida_q2_90"]);
  });

  it("carries calendar Q1 overspending into Q2 independently of paydays", async () => {
    await db.doc(`users/${uid}/configuracion/ingresoPrincipal`).set({ descripcion: "Salario", montoEstimado: 1000,
      fuente: "salario", frecuencia: "cada_2_semanas", fechaAncla: "2026-10-02", intervaloDias: 14, activa: true, notas: "" });
    await db.doc(`users/${uid}/configuracion/presupuestoFelo`).set({ limites: {
      comida: { mensual: 1200, quincenal: 600 }, gas: { mensual: 200, quincenal: 100 },
    } });
    await db.doc(`users/${uid}/gastos/previous`).set({ categoria: "comida", monto: 650, fecha: "2026-10-15T12:00:00Z" });
    await db.doc(`users/${uid}/gastos/current`).set({ categoria: "comida", monto: 500, fecha: "2026-10-30T12:00:00Z" });
    await device();
    expect(await evaluarAlertasUsuario(uid, new Date("2026-10-30T12:00:00Z")))
      .toMatchObject({ periodo: "2026-10", quincena: 2, alertasPresupuesto: 2, enviadas: 2 });
    expect(state.send.mock.calls.map(([message]) => message.data)).toEqual(expect.arrayContaining([
      expect.objectContaining({ alcance: "quincenal", nivel: "90", saldo: "550.00", limite: "600.00" }),
      expect.objectContaining({ alcance: "mensual", nivel: "90", saldo: "1150.00", limite: "1200.00" }),
    ]));
  });

  it("does not include next calendar month expenses in current alerts", async () => {
    await db.doc(`users/${uid}/configuracion/ingresoPrincipal`).set({ descripcion: "Salario", montoEstimado: 1000,
      fuente: "salario", frecuencia: "cada_2_semanas", fechaAncla: "2026-10-02", intervaloDias: 14, activa: true, notas: "" });
    await db.doc(`users/${uid}/configuracion/presupuestoFelo`).set({ limites: {
      comida: { mensual: 100, quincenal: 100 }, gas: { mensual: 100, quincenal: 100 },
    } });
    await db.doc(`users/${uid}/gastos/future-paycheck`).set({ categoria: "comida", monto: 1000, fecha: "2026-11-01T12:00:00Z" });
    await device();
    expect(await evaluarAlertasUsuario(uid, new Date("2026-10-29T12:00:00Z")))
      .toMatchObject({ periodo: "2026-10", quincena: 2, alertasPresupuesto: 0 });
    expect(state.send).not.toHaveBeenCalled();
  });
});


describe("Official card accounting parity for push", () => {
  it.each([
    { collection: "gastos", estado: "pendiente", monto: 75, expected: 100 },
    { collection: "gastos", estado: "contabilizada", monto: 75, expected: 175 },
    { collection: "gastos", estado: null, monto: 75, expected: 175 },
    { collection: "pagosTarjeta", estado: "pendiente", monto: 100, expected: 100 },
    { collection: "pagosTarjeta", estado: "contabilizada", monto: 100, expected: 0 },
    { collection: "pagosTarjeta", estado: null, monto: 100, expected: 0 },
    { collection: "pagosFijos", estado: "contabilizada", monto: 50, expected: 150 },
  ])("matches posted domain balance and principal alert: %j", async caso => {
    await card(); await device();
    const datos = { monto: caso.monto, fecha: "2026-10-19", creadoEn: "2026-10-19T12:00:00Z", tarjetaId: "card",
      categoria: null, metodo: "tarjeta", ...(caso.estado === null ? {} : { estadoTarjeta: caso.estado }) };
    await db.doc(`users/${uid}/${caso.collection}/transaction`).set(datos);
    const { cargarDatosTarjetas } = await import("@/lib/push/repository");
    const { calcularEstadoPagoTarjeta } = await import("@/lib/push/card-calculations");
    const { crearResumenTarjeta } = await import("@/lib/budget/credit-cards/summary");
    const { normalizarEstadoTarjeta } = await import("@/lib/budget/budget-data-normalizers");
    const tarjeta = { id: "card", nombre: "Tarjeta test", ultimosCuatro: "1234", saldoInicial: 100, fechaSaldoInicial: "2026-10-01",
      diaCorte: 25, diaPago: 20, activa: true, estrategiaPago: "saldo_completo" as const, pagoObjetivo: null, limiteCredito: null, notas: "" };
    const movimiento = { id: "transaction", concepto: "Transacción", monto: caso.monto, fecha: datos.fecha, creadoEn: datos.creadoEn,
      tarjetaId: "card", estadoTarjeta: normalizarEstadoTarjeta(caso.estado, true) };
    const resumen = crearResumenTarjeta(tarjeta,
      caso.collection === "gastos" ? [{ ...movimiento, categoria: null }] : [],
      caso.collection === "pagosFijos" ? [{ id: "transaction", compromisoId: "fixed", descripcion: "Fijo", monto: caso.monto,
        fecha: datos.fecha, metodo: "tarjeta", tarjetaId: "card", periodicidad: "mensual", referencia: "", notas: "" }] : [],
      caso.collection === "pagosTarjeta" ? [{ ...movimiento, categoria: "general" }] : [], new Date(2026, 9, 20, 12));
    const loaded = await cargarDatosTarjetas(uid);
    const push = calcularEstadoPagoTarjeta({ tarjeta: loaded.tarjetas[0], movimientos: loaded.movimientos, hoyISO: "2026-10-20" });
    expect(push.saldoActual).toBe(caso.expected);
    expect(push.saldoActual).toBe(resumen.saldoActual);
    expect(push.corteCubierto).toBe(resumen.corteCubierto);
    expect(push.montoAdicional).toBe(resumen.saldoAdicionalAntesCorte);
    const result = await evaluarAlertasUsuario(uid, now);
    expect(result.alertasTarjetas).toBe(caso.expected > 0 ? 1 : 0);
    if (caso.expected > 0) expect(state.send.mock.calls[0][0].data.monto).toBe(caso.expected.toFixed(2));
  });
  it("does not generate debt from pending-only purchases or bank-funded fixed payments", async () => {
    await card(); await device();
    await db.doc(`users/${uid}/tarjetasCredito/card`).update({ saldoInicial: 0 });
    await db.doc(`users/${uid}/gastos/pending`).set({ monto: 75, fecha: "2026-10-19", tarjetaId: "card", estadoTarjeta: "pendiente", categoria: null });
    await db.doc(`users/${uid}/pagosFijos/bank`).set({ monto: 50, fecha: "2026-10-19", tarjetaId: "card", metodo: "transferencia" });
    expect(await evaluarAlertasUsuario(uid, now)).toMatchObject({ alertasTarjetas: 0, enviadas: 0 });
    expect(state.send).not.toHaveBeenCalled();
  });
  it("keeps principal coverage despite later pending purchases, then alerts for a posted fixed charge", async () => {
    await card(); await device();
    await db.doc(`users/${uid}/pagosTarjeta/pay`).set({ monto: 100, fecha: "2026-10-20", creadoEn: "2026-10-20T12:00:00Z", tarjetaId: "card", estadoTarjeta: "contabilizada" });
    await db.doc(`users/${uid}/gastos/pending`).set({ monto: 75, fecha: "2026-10-21", tarjetaId: "card", estadoTarjeta: "pendiente", categoria: null });
    const later = new Date("2026-10-22T12:00:00Z");
    expect(await evaluarAlertasUsuario(uid, later)).toMatchObject({ alertasTarjetas: 0 });
    await db.doc(`users/${uid}/pagosFijos/fixed`).set({ monto: 50, fecha: "2026-10-21", tarjetaId: "card", metodo: "tarjeta" });
    expect(await evaluarAlertasUsuario(uid, later)).toMatchObject({ alertasTarjetas: 1, enviadas: 1 });
    expect(state.send.mock.calls[0][0].data).toMatchObject({ clase: "adicional", monto: "50.00" });
  });
});

describe("Push ignores independent bank settlement when computing official debt", () => {
  it.each([
    ["pendiente", "pendiente"], ["pendiente", "completado"],
    ["contabilizada", "pendiente"], ["contabilizada", "completado"],
  ])("uses issuer %s independently of bank %s", async (estadoTarjeta, estadoBanco) => {
    await card(); await device();
    await db.doc(`users/${uid}/pagosTarjeta/payment`).set({ monto: 100, fecha: "2026-10-19", creadoEn: "2026-10-19T12:00:00Z",
      tarjetaId: "card", estadoTarjeta, estadoBanco, fechaLiquidacionBanco: estadoBanco === "completado" ? "2026-10-20" : null });
    const { cargarDatosTarjetas } = await import("@/lib/push/repository");
    const { calcularEstadoPagoTarjeta } = await import("@/lib/push/card-calculations");
    const loaded = await cargarDatosTarjetas(uid);
    const push = calcularEstadoPagoTarjeta({ tarjeta: loaded.tarjetas[0], movimientos: loaded.movimientos, hoyISO: "2026-10-20" });
    expect(push.saldoActual).toBe(estadoTarjeta === "pendiente" ? 100 : 0);
    const result = await evaluarAlertasUsuario(uid, now);
    expect(result.alertasTarjetas).toBe(estadoTarjeta === "pendiente" ? 1 : 0);
  });
});


describe("Installment-aware existing card reminders", () => {
  it.each([true, false])("uses current installment once, not all financed principal; due=%s", async due => {
    await card(); await device();
    const p = planData({ principalOriginal: 100, capitalPendienteInicial: 100, fechaFotografia: "2026-10-01", cuotas: planData().cuotas.map((c, i) => ({ ...c, fecha: i === 0 && due ? "2026-10-25" : c.fecha, principal: 10 })) });
    await db.doc(`users/${uid}/planesCuotas/one`).set({ ...p, revision: 1 });
    const result = await evaluarAlertasUsuario(uid, now);
    expect(result.alertasTarjetas).toBe(due ? 1 : 0);
    if (due) expect(state.send.mock.calls[0][0].data.monto).toBe("10.00");
  });
});
