import { describe, expect, it } from "vitest";
import { crearResumenTarjeta } from "../credit-cards/summary";
import { calcularResumenCuentaGastos, type CuentaGastos } from "../expense-account";
import { normalizarEstadoBanco, fechaRetiroTarjeta } from "../card-payment-settlement";
import { proyectarSaldoCuenta } from "../cash-flow-projection";
import { generarCiclosPago } from "../pay-cycles";
import type { PagoTarjeta, TarjetaCredito } from "../types";

const tarjeta: TarjetaCredito = { id: "card", nombre: "Visa", ultimosCuatro: "1234", saldoInicial: 100, fechaSaldoInicial: "2026-10-01",
  diaCorte: 10, diaPago: 20, activa: true, estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 1000, notas: "" };
const cuenta: CuentaGastos = { id: "cuenta-gastos", nombre: "Banco", saldoInicial: 1000, fechaSaldoInicial: "2026-10-01", activa: true,
  ingresosIncluidosEnSaldoInicial: [], gastosIncluidosEnSaldoInicial: [], pagosFijosIncluidosEnSaldoInicial: [], pagosTarjetaIncluidosEnSaldoInicial: [] };
const hoy = new Date(2026, 10, 5, 12);
function pago(overrides: Partial<PagoTarjeta> = {}): PagoTarjeta {
  return { id: "payment", concepto: "Pago", monto: 40, categoria: "general", fecha: "2026-11-03", creadoEn: "2026-11-03T12:00:00Z",
    tarjetaId: "card", origenFondos: "cuenta_gastos", estadoTarjeta: "pendiente", estadoBanco: "pendiente", fechaLiquidacionBanco: null, ...overrides };
}
function calcular(pagos: PagoTarjeta[], banco = cuenta, fecha = hoy) {
  const card = crearResumenTarjeta(tarjeta, [], [], pagos, fecha);
  const bank = calcularResumenCuentaGastos(banco, [], [], [], [], pagos,
    [{ tarjetaId: tarjeta.id, montoReservarCuenta: card.montoReservarCuenta }], 1, fecha, [], [{ apartado: 200, archivada: false }]);
  return { card, bank };
}
const combinaciones = [
  { estadoTarjeta: "pendiente", estadoBanco: "pendiente", deuda: 100, efectivo: 1000, reserva: 100 },
  { estadoTarjeta: "contabilizada", estadoBanco: "pendiente", deuda: 60, efectivo: 1000, reserva: 100 },
  { estadoTarjeta: "pendiente", estadoBanco: "completado", deuda: 100, efectivo: 960, reserva: 60 },
  { estadoTarjeta: "contabilizada", estadoBanco: "completado", deuda: 60, efectivo: 960, reserva: 60 },
] as const;

describe("Independent issuer posting and bank settlement", () => {
  it.each(combinaciones)("keeps cash and debt independent: $estadoTarjeta / $estadoBanco", c => {
    const result = calcular([pago({ estadoTarjeta: c.estadoTarjeta, estadoBanco: c.estadoBanco,
      fechaLiquidacionBanco: c.estadoBanco === "completado" ? "2026-11-04" : null })]);
    expect(result.card).toMatchObject({ saldoActual: c.deuda, montoReservarCuenta: c.reserva });
    expect(result.bank).toMatchObject({ saldoActual: c.efectivo, totalComprometido: c.reserva + 200, disponibleReal: 700, totalAhorroApartado: 200 });
    expect(result.bank.totalEgresos).toBe(1000 - c.efectivo);
  });
  it.each(["pendiente", "contabilizada"] as const)("reserves an unpaid bank withdrawal outside the window when issuer is %s", estadoTarjeta => {
    expect(calcular([pago({ estadoTarjeta })], cuenta, new Date(2026, 10, 1, 12)).card.montoReservarCuenta).toBe(40);
  });
  it("covers multiple partial payments without adding debt and bank reservations twice", () => {
    const pagos = [pago(), pago({ id: "posted", monto: 30, estadoTarjeta: "contabilizada" }),
      pago({ id: "debited", monto: 20, estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-04" })];
    const { card, bank } = calcular(pagos);
    expect(card).toMatchObject({ saldoActual: 70, pagosPendientes: 60, montoReservarCuenta: 80 });
    expect(bank).toMatchObject({ saldoActual: 980, disponibleReal: 700 });
  });
  it("preserves available cash in either transition order on the same payment", () => {
    for (const first of ["issuer", "bank"]) {
      let actual = pago({ monto: 100 });
      const initial = calcular([actual]);
      actual = first === "issuer" ? { ...actual, estadoTarjeta: "contabilizada" }
        : { ...actual, estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-04" };
      expect(calcular([actual]).bank.disponibleReal).toBe(initial.bank.disponibleReal);
      actual = { ...actual, estadoTarjeta: "contabilizada", estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-04" };
      expect(calcular([actual]).bank).toMatchObject({ saldoActual: 900, totalEgresos: 100, disponibleReal: 700 });
      expect(calcular([actual]).card.saldoActual).toBe(0);
    }
  });
  it.each(combinaciones)("handles amount edits without duplicating: $estadoTarjeta / $estadoBanco", c => {
    const { card, bank } = calcular([pago({ monto: 75, estadoTarjeta: c.estadoTarjeta, estadoBanco: c.estadoBanco,
      fechaLiquidacionBanco: c.estadoBanco === "completado" ? "2026-11-04" : null })]);
    expect(card.saldoActual).toBe(c.estadoTarjeta === "contabilizada" ? 25 : 100);
    expect(bank.saldoActual).toBe(c.estadoBanco === "completado" ? 925 : 1000);
    expect(bank.disponibleReal).toBe(700);
  });
  it.each(combinaciones)("never withdraws or reserves an external payment: $estadoTarjeta / $estadoBanco", c => {
    const { card, bank } = calcular([pago({ origenFondos: "cuenta_externa", estadoTarjeta: c.estadoTarjeta, estadoBanco: c.estadoBanco })]);
    expect(bank.saldoActual).toBe(1000);
    expect(card.montoReservarCuenta).toBe(c.deuda); // Only remaining posted debt requires funding.
    expect(bank.totalEgresos).toBe(0);
  });
  it.each([undefined, "pendiente", "contabilizada"] as const)("keeps legacy fallback for issuer %s", estadoTarjeta => {
    const legacy = pago({ estadoTarjeta }); delete legacy.estadoBanco; delete legacy.fechaLiquidacionBanco;
    expect(normalizarEstadoBanco(legacy)).toBe(estadoTarjeta === "pendiente" ? "pendiente" : "completado");
    expect(fechaRetiroTarjeta(legacy)).toBe("2026-11-03");
    const old = calcular([legacy]);
    const normalized = calcular([pago({ estadoTarjeta, estadoBanco: normalizarEstadoBanco(legacy) })]);
    expect(old.card).toEqual(normalized.card);
    expect(old.bank).toMatchObject({ saldoActual: normalized.bank.saldoActual, disponibleReal: normalized.bank.disponibleReal,
      totalEgresos: normalized.bank.totalEgresos });
  });
  it("does not re-debit snapshot IDs and uses bank date across recalibration", () => {
    const banco = { ...cuenta, fechaSaldoInicial: "2026-11-04", pagosTarjetaIncluidosEnSaldoInicial: ["included"] };
    const original = pago({ fecha: "2026-11-02", estadoTarjeta: "contabilizada", estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-05" });
    expect(calcular([original], banco).bank.saldoActual).toBe(960);
    expect(calcular([{ ...original, fechaLiquidacionBanco: "2026-11-03" }], banco).bank.saldoActual).toBe(1000);
    expect(calcular([{ ...original, id: "included" }], banco).bank.saldoActual).toBe(1000);
    expect(calcular([pago({ fecha: "2026-11-02", estadoTarjeta: "contabilizada" })], banco).card.montoReservarCuenta).toBe(100);
  });
  it("keeps other cards isolated, including overpayments and bank withdrawals older than the card baseline", () => {
    const foreign = pago({ tarjetaId: "other", monto: 200 });
    expect(calcular([foreign]).card.montoReservarCuenta).toBe(100);
    const result = calcular([pago({ monto: 120, estadoTarjeta: "contabilizada" })]);
    expect(result.card).toMatchObject({ saldoActual: 0, creditoAFavor: 20, montoReservarCuenta: 120 });
    expect(result.bank.disponibleReal).toBe(680);
    expect(calcular([pago({ fecha: "2026-09-01", estadoTarjeta: "contabilizada" })]).card.montoReservarCuenta).toBe(140);
  });
  it.each(combinaciones)("forecasts each bank withdrawal once: $estadoTarjeta / $estadoBanco", c => {
    const pagos = [pago({ estadoTarjeta: c.estadoTarjeta, estadoBanco: c.estadoBanco, fechaLiquidacionBanco: c.estadoBanco === "completado" ? "2026-11-04" : null })];
    const { bank } = calcular(pagos);
    const proximoCiclo = generarCiclosPago({ configuracion: { id: "ingresoPrincipal", fechaAncla: "2026-11-12", intervaloDias: 14 },
      fechaInicio: "2026-11-12", cantidad: 1, fechaReferencia: "2026-11-05" })[0];
    const result = proyectarSaldoCuenta({ hoy: "2026-11-05", cuenta, resumenCuenta: bank, proximoCiclo, montoEstimado: 0,
      ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [tarjeta], gastos: [], pagosTarjeta: pagos });
    expect(result.salidasPrevistas).toBe(c.estadoBanco === "completado" ? 60 : 100);
    expect(result.saldoFinal).toBe(900);
  });
});

it("does not fund a debited payment again when issuer recognition is scheduled after the forecast", () => {
  const pagos = [pago({ fecha: "2026-11-20", estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-04" })];
  const { bank } = calcular(pagos);
  const proximoCiclo = generarCiclosPago({ configuracion: { id: "ingresoPrincipal", fechaAncla: "2026-11-12", intervaloDias: 14 },
    fechaInicio: "2026-11-12", cantidad: 1, fechaReferencia: "2026-11-05" })[0];
  const result = proyectarSaldoCuenta({ hoy: "2026-11-05", cuenta, resumenCuenta: bank, proximoCiclo, montoEstimado: 0,
    ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [tarjeta], gastos: [], pagosTarjeta: pagos });
  expect(result).toMatchObject({ saldoInicial: 960, salidasPrevistas: 60, saldoFinal: 900 });
});
