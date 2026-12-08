import { describe, expect, it } from "vitest";
import { calcularResumenCuentaGastos, type CuentaGastos } from "../expense-account";
import { crearResumenTarjeta } from "../credit-cards/summary";
import { normalizarOrigenFondosPago, pagoTarjetaSaleDeCuenta, validarOrigenFondosPago } from "../payment-origin";
import type { PagoTarjeta, TarjetaCredito } from "../types";

const cuenta: CuentaGastos = { id: "cuenta-gastos", nombre: "Banco", saldoInicial: 1000, fechaSaldoInicial: "2026-10-01", activa: true,
  ingresosIncluidosEnSaldoInicial: [], gastosIncluidosEnSaldoInicial: [], pagosFijosIncluidosEnSaldoInicial: [], pagosTarjetaIncluidosEnSaldoInicial: [] };
const tarjeta: TarjetaCredito = { id: "card", nombre: "Tarjeta", ultimosCuatro: "1234", saldoInicial: 100, fechaSaldoInicial: "2026-10-01",
  diaCorte: 25, diaPago: 20, activa: true, estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 1000, notas: "" };
function payment(overrides: Partial<PagoTarjeta> = {}): PagoTarjeta {
  return { id: "payment", concepto: "Pago", monto: 100, categoria: "general", fecha: "2026-10-20", creadoEn: "2026-10-20T12:00:00Z",
    tarjetaId: "card", estadoTarjeta: "contabilizada", referencia: "", notas: "", ...overrides };
}
function balances(pagos: PagoTarjeta[]) {
  const reference = new Date(2026, 9, 22, 12);
  const card = crearResumenTarjeta(tarjeta, [], [], pagos, reference);
  const bank = calcularResumenCuentaGastos(cuenta, [], [], [], [], pagos, [{ tarjetaId: tarjeta.id, montoReservarCuenta: card.montoReservarCuenta }], 2, reference);
  return { card, bank };
}

describe("Card payment funding source", () => {
  it("preserves historical payments as withdrawals from the configured account", () => {
    expect(normalizarOrigenFondosPago(undefined)).toBe("cuenta_gastos");
    expect(validarOrigenFondosPago(undefined)).toBe("cuenta_gastos");
    expect(pagoTarjetaSaleDeCuenta({})).toBe(true);
    expect(balances([payment()]).bank.saldoActual).toBe(900);
  });

  it("reduces card debt without reducing configured bank cash when paid externally", () => {
    const { bank, card } = balances([payment({ origenFondos: "cuenta_externa" })]);
    expect(card.saldoActual).toBe(0);
    expect(card.pagosDesdeSaldo).toBe(100);
    expect(bank.saldoActual).toBe(1000);
    expect(bank.totalEgresosTarjetas).toBe(0);
    expect(bank.disponibleReal).toBe(1000);
    expect(bank.movimientos.filter(movement => movement.tipo === "pago_tarjeta")).toEqual([]);
  });

  it("subtracts only the portion funded by the configured account", () => {
    const { bank, card } = balances([
      payment({ id: "own", monto: 75, origenFondos: "cuenta_gastos" }),
      payment({ id: "external", monto: 25, origenFondos: "cuenta_externa" }),
    ]);
    expect(card.saldoActual).toBe(0);
    expect(bank.saldoActual).toBe(925);
    expect(bank.cantidadPagosTarjeta).toBe(1);
    expect(bank.totalEgresosTarjetas).toBe(75);
  });

  it("changes bank accounting when editing the origin, while preserving the same card payment", () => {
    const external = payment({ origenFondos: "cuenta_externa" });
    const own = { ...external, origenFondos: "cuenta_gastos" as const };
    expect(balances([external]).bank.saldoActual).toBe(1000);
    expect(balances([own]).bank.saldoActual).toBe(900);
    expect(balances([external]).card.saldoActual).toBe(balances([own]).card.saldoActual);
  });

  it("does not post a pending external payment prematurely", () => {
    const { bank, card } = balances([payment({ origenFondos: "cuenta_externa", estadoTarjeta: "pendiente" })]);
    expect(bank.saldoActual).toBe(1000);
    expect(card.saldoActual).toBe(100);
    expect(card.pagosPendientes).toBe(100);
  });

  it.each([null, "", "other-user-account", 7, {}, []])("rejects invalid new source %j while conservatively reading historical data", value => {
    expect(() => validarOrigenFondosPago(value)).toThrow("origen válido");
    expect(normalizarOrigenFondosPago(value)).toBe("cuenta_gastos");
  });
});


describe("Pending payment bank reservations", () => {
  it.each([undefined, "cuenta_gastos", "cuenta_externa"] as const)("reserves only operating payments outside the window: %s", origenFondos => {
    const pagos = [payment({ monto: 150, origenFondos, estadoTarjeta: "pendiente" })];
    const card = crearResumenTarjeta(tarjeta, [], [], pagos, new Date(2026, 9, 10, 12));
    expect(card).toMatchObject({ saldoActual: 100, pagosPendientes: 150, saldoProyectado: 0, montoReservarCuenta: origenFondos === "cuenta_externa" ? 0 : 150 });
  });
  it("keeps posted debt reserved inside the window until the external payment posts", () => {
    const pending = payment({ monto: 150, origenFondos: "cuenta_externa", estadoTarjeta: "pendiente" });
    expect(balances([pending]).card).toMatchObject({ saldoActual: 100, montoReservarCuenta: 100, corteCubierto: false });
    const posted = balances([{ ...pending, estadoTarjeta: "contabilizada" }]);
    expect(posted.card).toMatchObject({ saldoActual: 0, creditoAFavor: 50, montoReservarCuenta: 0 });
    expect(posted.bank).toMatchObject({ saldoActual: 1000, disponibleReal: 1000 });
  });
  it("reserves mixed own pending payments once without including external amounts", () => {
    const own = payment({ id: "own", monto: 120, estadoTarjeta: "pendiente" });
    const external = payment({ id: "external", monto: 300, origenFondos: "cuenta_externa", estadoTarjeta: "pendiente" });
    const result = balances([own, external]);
    expect(result.card).toMatchObject({ pagosPendientes: 420, saldoActual: 100, montoReservarCuenta: 120 });
    expect(result.bank).toMatchObject({ saldoActual: 1000, totalDeudaTarjetas: 120, disponibleReal: 880 });
    expect(balances([{ ...own, origenFondos: "cuenta_externa" }, external]).card.montoReservarCuenta).toBe(100);
  });
  it("does not attribute another card's external pending payment to this card", () => {
    expect(balances([payment({ tarjetaId: "other", monto: 900, origenFondos: "cuenta_externa", estadoTarjeta: "pendiente" })]).card)
      .toMatchObject({ pagosPendientes: 0, montoReservarCuenta: 100 });
  });
});
