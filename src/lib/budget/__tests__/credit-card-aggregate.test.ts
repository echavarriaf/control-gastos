import { describe, expect, it } from "vitest";
import { crearResumenTarjetas } from "@/lib/budget/credit-cards/aggregate";
import type { GastoVariable, PagoFijo, PagoTarjeta, TarjetaCredito } from "@/lib/budget/types";

function card(id: string, nombre: string, saldoInicial: number, activa = true): TarjetaCredito {
  return { id, nombre, saldoInicial, activa, ultimosCuatro: "1234", fechaSaldoInicial: "2026-10-01",
    diaCorte: 25, diaPago: 20, estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 1000, notas: "",
  };
}
const now = new Date(2026, 9, 10, 12);
describe("Pure aggregate card summary", () => {
  it("starts every aggregate at zero without cards", () => {
    expect(crearResumenTarjetas({ tarjetas: [], gastos: [], pagosFijos: [], pagos: [] }, now)).toEqual({
      resumenes: [], totalSaldoActual: 0, totalPagoTotal: 0, totalCreditoAFavor: 0,
      totalCompras: 0, totalCargosFijos: 0, totalPagos: 0, totalPagoAdicionalAntesCorte: 0,
      totalComprasPendientes: 0, totalPagosPendientes: 0, totalSaldoProyectado: 0,
    });
  });

  it("keeps active cards first and sorts by name without mutating the supplied list", () => {
    const tarjetas = [card("inactive", "Alfa", 0, false), card("beta", "Beta", 0), card("alfa", "Alfa", 0)];
    const result = crearResumenTarjetas({ tarjetas, gastos: [], pagosFijos: [], pagos: [] }, now);
    expect(result.resumenes.map(value => value.tarjeta.id)).toEqual(["alfa", "beta", "inactive"]);
    expect(tarjetas.map(value => value.id)).toEqual(["inactive", "beta", "alfa"]);
  });

  it("preserves purchases, fixed charges, overpayment credit and pending exclusions in totals", () => {
    const tarjetas = [card("b", "Beta", 100), card("inactive", "Inactiva", 50, false), card("a", "Alfa", 0)];
    const gastos: GastoVariable[] = [
      { id: "posted", concepto: "Compra", monto: 20, categoria: null, fecha: "2026-10-05", creadoEn: "2026-10-05T12:00:00Z",
        metodoPago: "tarjeta_credito", tarjetaId: "a", estadoTarjeta: "contabilizada", categoriaTarjetaId: "other", categoriaTarjetaNombre: "Otro", comentario: "Compra" },
      { id: "pending", concepto: "Pendiente", monto: 500, categoria: null, fecha: "2026-10-05", creadoEn: "2026-10-05T12:00:00Z",
        metodoPago: "tarjeta_credito", tarjetaId: "a", estadoTarjeta: "pendiente", categoriaTarjetaId: "other", categoriaTarjetaNombre: "Otro", comentario: "Compra" },
    ];
    const pagosFijos: PagoFijo[] = [{ id: "fixed", compromisoId: "bill", descripcion: "Cargo fijo", monto: 10,
      fecha: "2026-10-05", metodo: "tarjeta", tarjetaId: "a", estadoTarjeta: "contabilizada", periodicidad: "mensual", referencia: "", notas: "" }];
    const pagos: PagoTarjeta[] = [{ id: "payment", concepto: "Abono", monto: 150, categoria: "general", fecha: "2026-10-06",
      creadoEn: "2026-10-06T12:00:00Z", tarjetaId: "b", estadoTarjeta: "contabilizada", referencia: "", notas: "" }];
    const result = crearResumenTarjetas({ tarjetas, gastos, pagosFijos, pagos }, now);
    // Credit remains separate; an overpaid card does not offset another card's debt.
    expect(result).toMatchObject({ totalSaldoActual: 80, totalPagoTotal: 80, totalCreditoAFavor: 50,
      totalCompras: 20, totalCargosFijos: 10, totalPagos: 150, totalPagoAdicionalAntesCorte: 0,
    });
    expect(result.resumenes.find(value => value.tarjeta.id === "a")?.comprasPendientes).toBe(500);
  });
});

describe("Pending and projected card aggregates", () => {
  const compra = (monto: number, tarjetaId = "a", estadoTarjeta: "pendiente" | "contabilizada" = "pendiente"): GastoVariable => ({
    id: `purchase-${tarjetaId}`, concepto: "Compra", monto, categoria: null, fecha: "2026-10-05", creadoEn: "2026-10-05T12:00:00Z",
    metodoPago: "tarjeta_credito", tarjetaId, estadoTarjeta,
  });
  const pago = (estadoBanco: "pendiente" | "completado", estadoTarjeta: "pendiente" | "contabilizada" = "pendiente", origenFondos: "cuenta_gastos" | "cuenta_externa" = "cuenta_gastos"): PagoTarjeta => ({
    id: "payment", concepto: "Pago", monto: 40, categoria: "general", fecha: "2026-10-06", creadoEn: "2026-10-06T12:00:00Z", tarjetaId: "a",
    estadoTarjeta, estadoBanco, fechaLiquidacionBanco: estadoBanco === "completado" ? "2026-10-06" : null, origenFondos,
  });
  it("derives example A/B totals without changing official metrics before posting", () => {
    const tarjetas = [card("a", "Visa", 100)];
    const pending = crearResumenTarjetas({ tarjetas, gastos: [compra(75)], pagos: [], pagosFijos: [] }, now);
    const posted = crearResumenTarjetas({ tarjetas, gastos: [compra(75, "a", "contabilizada")], pagos: [], pagosFijos: [] }, now);
    expect(pending).toMatchObject({ totalSaldoActual: 100, totalCompras: 0, totalComprasPendientes: 75, totalPagosPendientes: 0, totalSaldoProyectado: 175 });
    expect(posted).toMatchObject({ totalSaldoActual: 175, totalCompras: 75, totalComprasPendientes: 0, totalPagosPendientes: 0, totalSaldoProyectado: 175 });
  });
  it.each(["pendiente", "completado"] as const)("uses issuer pending amounts independently of bank %s", estadoBanco => {
    const result = crearResumenTarjetas({ tarjetas: [card("a", "Visa", 100)], gastos: [compra(75)], pagos: [pago(estadoBanco)], pagosFijos: [] }, now);
    expect(result).toMatchObject({ totalSaldoActual: 100, totalPagos: 0, totalComprasPendientes: 75, totalPagosPendientes: 40, totalSaldoProyectado: 135 });
  });
  it("includes external issuer-pending payments in the projection without treating them as posted", () => {
    const result = crearResumenTarjetas({ tarjetas: [card("a", "Visa", 100)], gastos: [], pagos: [pago("completado", "pendiente", "cuenta_externa")], pagosFijos: [] }, now);
    expect(result).toMatchObject({ totalSaldoActual: 100, totalPagosPendientes: 40, totalSaldoProyectado: 60 });
    expect(result.resumenes[0].montoReservarCuenta).toBe(0);
  });
  it("keeps per-card credit separate, includes inactive cards and rounds sums to cents", () => {
    const result = crearResumenTarjetas({ tarjetas: [card("a", "Visa", -200), card("b", "Otra", 100), card("c", "Inactiva", 0, false)],
      gastos: [compra(75), compra(0.1, "b"), compra(0.2, "c")], pagos: [], pagosFijos: [] }, now);
    expect(result).toMatchObject({ totalSaldoActual: 100, totalCreditoAFavor: 200, totalComprasPendientes: 75.3, totalPagosPendientes: 0, totalSaldoProyectado: 100.3 });
    expect(result.totalSaldoProyectado).toBe(result.resumenes.reduce((total, resumen) => Math.round((total + resumen.saldoProyectado) * 100) / 100, 0));
  });
  it("keeps historical purchases without a state posted and ignores transactions before the card baseline", () => {
    const historical = compra(25); delete historical.estadoTarjeta;
    const earlier = { ...compra(80), id: "earlier", fecha: "2026-09-01" };
    const result = crearResumenTarjetas({ tarjetas: [card("a", "Visa", 100)], gastos: [historical, earlier], pagos: [], pagosFijos: [] }, now);
    expect(result).toMatchObject({ totalSaldoActual: 125, totalComprasPendientes: 0, totalSaldoProyectado: 125 });
  });
});
