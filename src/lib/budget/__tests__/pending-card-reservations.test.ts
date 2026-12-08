import { describe, expect, it } from "vitest";
import { normalizarEstadoTarjeta } from "../budget-data-normalizers";
import { crearResumenTarjetas } from "../credit-cards/aggregate";
import { construirMovimientosTarjeta } from "../credit-cards/timeline";
import { evaluarActividadPosteriorCobertura, evaluarCoberturaCorte } from "../credit-cards/payment-coverage";
import type { ResumenTarjetaActual } from "../credit-cards/types";
import { calcularResumenCuentaGastos, type CuentaGastos } from "../expense-account";
import { proyectarSaldoCuenta } from "../cash-flow-projection";
import { generarCiclosPago } from "../pay-cycles";
import type { CompromisoFijo, GastoVariable, PagoFijo, PagoTarjeta, TarjetaCredito } from "../types";

const dentroVentana = new Date(2026, 9, 22, 12);
const fueraVentana = new Date(2026, 9, 10, 12);
const tarjeta: TarjetaCredito = { id: "card", nombre: "Tarjeta", ultimosCuatro: "1234", saldoInicial: 0,
  fechaSaldoInicial: "2026-10-01", diaCorte: 25, diaPago: 20, activa: true, estrategiaPago: "saldo_completo",
  pagoObjetivo: null, limiteCredito: 1000, notas: "" };
const cuenta: CuentaGastos = { id: "cuenta-gastos", nombre: "Banco", saldoInicial: 2000, fechaSaldoInicial: "2026-10-01", activa: true,
  ingresosIncluidosEnSaldoInicial: [], gastosIncluidosEnSaldoInicial: [], pagosFijosIncluidosEnSaldoInicial: [], pagosTarjetaIncluidosEnSaldoInicial: [] };
const compromiso: CompromisoFijo = { id: "fixed", descripcion: "Compromiso", monto: 150, diaVencimiento: 24,
  quincenaPresupuestaria: 2, prioridad: 1, metodoPagoPreferido: "transferencia", tarjetaId: null, activo: true };
const ahorros = [{ apartado: 200, archivada: false }];
function compra(overrides: Partial<GastoVariable> = {}): GastoVariable {
  return { id: "purchase", concepto: "Compra", monto: 75, fecha: "2026-10-05", creadoEn: "2026-10-05T12:00:00Z",
    categoria: null, categoriaTarjetaId: "other", categoriaTarjetaNombre: "Otro", comentario: "Compra",
    metodoPago: "tarjeta_credito", tarjetaId: tarjeta.id, estadoTarjeta: "pendiente", ...overrides };
}
const contabilizada = compra({ id: "posted", monto: 100, estadoTarjeta: "contabilizada" });
const pago: PagoTarjeta = { id: "payment", concepto: "Pago principal", monto: 100, fecha: "2026-10-20",
  creadoEn: "2026-10-20T12:00:00Z", categoria: "general", tarjetaId: tarjeta.id, estadoTarjeta: "contabilizada" };

interface Opciones {
  tarjetas?: TarjetaCredito[];
  pagos?: PagoTarjeta[];
  pagosFijos?: PagoFijo[];
  compromisos?: CompromisoFijo[];
  banco?: CuentaGastos;
  fecha?: Date;
}
function calcular(gastos: GastoVariable[], { tarjetas = [tarjeta], pagos = [], pagosFijos = [], compromisos = [compromiso],
  banco = cuenta, fecha = dentroVentana }: Opciones = {}) {
  const tarjetasResumen = crearResumenTarjetas({ tarjetas, gastos, pagosFijos, pagos }, fecha);
  const bancoResumen = calcularResumenCuentaGastos(banco, [], gastos, pagosFijos, compromisos, pagos,
    tarjetasResumen.resumenes.map(resumen => ({ tarjetaId: resumen.tarjeta.id, montoReservarCuenta: resumen.montoReservarCuenta })),
    2, fecha, [], ahorros);
  return { tarjetas: tarjetasResumen, banco: bancoResumen, tarjeta: tarjetasResumen.resumenes[0] };
}
function oficiales(resumen: ResumenTarjetaActual) {
  return { saldo: resumen.saldoActual, compras: resumen.comprasDesdeSaldo, pagoTotal: resumen.montoPagoTotal,
    reserva: resumen.montoReservarCuenta, credito: resumen.creditoAFavor, disponible: resumen.creditoDisponible,
    saldoCorte: resumen.saldoAlInicioVentana, objetivo: resumen.montoObjetivoVentana, cubierto: resumen.corteCubierto,
    pagoPrincipal: resumen.pagoPrincipalCorte, principalRealizado: resumen.pagoPrincipalCorteRealizado,
    comprasPosteriores: resumen.comprasPosterioresCobertura, pagosPosteriores: resumen.pagosPosterioresCobertura,
    adicional: resumen.saldoAdicionalAntesCorte, requiereAdicional: resumen.requierePagoAdicionalAntesCorte };
}

describe("Pending purchases never reserve operating cash", () => {
  it.each([dentroVentana, fueraVentana])("keeps a pending-only card out of official accounting at %s", fecha => {
    const sinCompra = calcular([], { fecha });
    const result = calcular([compra()], { fecha });
    expect(oficiales(result.tarjeta)).toEqual(oficiales(sinCompra.tarjeta));
    expect(result.tarjeta).toMatchObject({ saldoActual: 0, comprasDesdeSaldo: 0, comprasPendientes: 75, saldoProyectado: 75, montoReservarCuenta: 0 });
    expect(result.tarjetas).toMatchObject({ totalSaldoActual: 0, totalCompras: 0, totalPagoTotal: 0 });
    expect(result.banco).toEqual(sinCompra.banco);
    expect(result.banco).toMatchObject({ saldoActual: 2000, totalComprometido: 350, disponibleReal: 1650 });
  });

  it.each([{ fecha: dentroVentana, reserva: 100 }, { fecha: fueraVentana, reserva: 0 }])("keeps posted purchases governed by the payment window: %j", ({ fecha, reserva }) => {
    const result = calcular([contabilizada], { fecha });
    expect(result.tarjeta).toMatchObject({ saldoActual: 100, comprasDesdeSaldo: 100, comprasPendientes: 0, montoReservarCuenta: reserva });
    expect(result.banco).toMatchObject({ saldoActual: 2000, totalComprometido: 350 + reserva, disponibleReal: 1650 - reserva });
  });

  it("derives synthetic example A without reserving the pending $75", () => {
    const before = calcular([contabilizada]);
    const result = calcular([contabilizada, compra()]);
    expect(result.tarjeta).toMatchObject({ saldoActual: 100, comprasPendientes: 75, saldoProyectado: 175, montoReservarCuenta: 100 });
    expect(oficiales(result.tarjeta)).toEqual(oficiales(before.tarjeta));
    expect(result.banco).toEqual(before.banco);
    expect(result.banco).toMatchObject({ saldoActual: 2000, totalReservasFijas: 150, totalDeudaTarjetas: 100,
      totalSolapamientoTarjetas: 0, totalAhorroApartado: 200, totalComprometido: 450, disponibleReal: 1550 });
  });

  it("derives synthetic example B when the same purchase posts exactly once", () => {
    const pendiente = compra();
    const result = calcular([contabilizada, { ...pendiente, estadoTarjeta: "contabilizada" }]);
    expect(result.tarjeta).toMatchObject({ saldoActual: 175, comprasDesdeSaldo: 175, comprasPendientes: 0, saldoProyectado: 175, montoReservarCuenta: 175 });
    expect(result.banco).toMatchObject({ saldoActual: 2000, totalReservasFijas: 150, totalDeudaTarjetas: 175,
      totalSolapamientoTarjetas: 0, totalAhorroApartado: 200, totalComprometido: 525, disponibleReal: 1475 });
    expect(result.banco.totalEgresos).toBe(0);
  });

  it("treats a historical purchase without state as posted without a migration", () => {
    const historica = { ...contabilizada };
    delete historica.estadoTarjeta;
    expect(normalizarEstadoTarjeta(historica.estadoTarjeta, true)).toBe("contabilizada");
    expect(calcular([historica])).toEqual(calcular([contabilizada]));
  });

  it("keeps pending purchases out of raw official timelines and cutoff coverage", () => {
    const gastos = [contabilizada, compra()];
    expect(construirMovimientosTarjeta(tarjeta, gastos, [], [pago]).map(movimiento => movimiento.id)).toEqual(["posted", "payment"]);
    const cobertura = evaluarCoberturaCorte(tarjeta, [contabilizada], [], [pago], dentroVentana);
    expect(evaluarCoberturaCorte(tarjeta, gastos, [], [pago], dentroVentana)).toEqual(cobertura);
    expect(cobertura).toMatchObject({ saldoAlInicioVentana: 100, montoObjetivoVentana: 100, corteCubierto: true });
  });

  it("does not create an additional requirement after principal coverage until the purchase posts", () => {
    const pendiente = compra({ fecha: "2026-10-21", creadoEn: "2026-10-21T12:00:00Z" });
    const before = calcular([contabilizada], { pagos: [pago] });
    const result = calcular([contabilizada, pendiente], { pagos: [pago] });
    expect(oficiales(result.tarjeta)).toEqual(oficiales(before.tarjeta));
    expect(result.tarjeta).toMatchObject({ corteCubierto: true, saldoAdicionalAntesCorte: 0, requierePagoAdicionalAntesCorte: false, montoReservarCuenta: 0 });
    expect(result.banco).toEqual(before.banco);
    const cobertura = evaluarCoberturaCorte(tarjeta, [contabilizada], [], [pago], dentroVentana);
    expect(evaluarActividadPosteriorCobertura(tarjeta, [contabilizada, pendiente], [], [pago], dentroVentana, cobertura))
      .toMatchObject({ comprasPosterioresCobertura: 0, saldoAdicionalAntesCorte: 0, requierePagoAdicionalAntesCorte: false });
    expect(calcular([contabilizada, { ...pendiente, estadoTarjeta: "contabilizada" }], { pagos: [pago] }).tarjeta)
      .toMatchObject({ corteCubierto: true, saldoActual: 75, saldoAdicionalAntesCorte: 75, requierePagoAdicionalAntesCorte: true, montoReservarCuenta: 75 });
  });

  it("changes only pending/projected amounts when editing a pending purchase", () => {
    const original = compra();
    const before = calcular([contabilizada, original]);
    const result = calcular([contabilizada, { ...original, monto: 125, fecha: "2026-10-21" }]);
    expect(oficiales(result.tarjeta)).toEqual(oficiales(before.tarjeta));
    expect(result.tarjeta).toMatchObject({ comprasPendientes: 125, saldoProyectado: 225 });
    expect(result.banco).toEqual(before.banco);
    expect(original.monto).toBe(75);
  });

  it("changes only pending/projected amounts when deleting a pending purchase", () => {
    const before = calcular([contabilizada, compra()]);
    const result = calcular([contabilizada]);
    expect(oficiales(result.tarjeta)).toEqual(oficiales(before.tarjeta));
    expect(result.tarjeta).toMatchObject({ comprasPendientes: 0, saldoProyectado: 100 });
    expect(result.banco).toEqual(before.banco);
  });

  it("isolates pending and posted purchases across multiple cards", () => {
    const tarjetas = [tarjeta, { ...tarjeta, id: "second" }];
    const posted = [contabilizada, compra({ id: "second-posted", tarjetaId: "second", monto: 30, estadoTarjeta: "contabilizada" })];
    const before = calcular(posted, { tarjetas });
    const result = calcular([...posted, compra(), compra({ id: "second-pending", tarjetaId: "second", monto: 200 })], { tarjetas });
    expect(result.tarjetas).toMatchObject({ totalSaldoActual: 130, totalCompras: 130, totalPagoTotal: 130 });
    expect(result.tarjetas.resumenes.map(oficiales)).toEqual(before.tarjetas.resumenes.map(oficiales));
    expect(result.banco).toEqual(before.banco);
    expect(result.banco).toMatchObject({ totalDeudaTarjetas: 130, disponibleReal: 1520 });
  });

  it.each([50, 150])("preserves fixed card charges, full partial reserves and per-card overlap for %s", monto => {
    const fijo: PagoFijo = { id: "fixed-payment", compromisoId: compromiso.id, descripcion: "Fijo", monto, fecha: "2026-10-21",
      metodo: "tarjeta", periodicidad: "mensual", tarjetaId: tarjeta.id, estadoTarjeta: "contabilizada", referencia: "", notas: "" };
    const before = calcular([], { pagosFijos: [fijo] });
    const result = calcular([compra()], { pagosFijos: [fijo] });
    expect(result.banco).toEqual(before.banco);
    expect(result.tarjeta).toMatchObject({ saldoActual: monto, cargosFijosDesdeSaldo: monto, montoReservarCuenta: monto });
    expect(result.banco).toMatchObject({ saldoActual: 2000, totalReservasFijas: monto === 50 ? 150 : 0,
      totalSolapamientoTarjetas: monto === 50 ? 50 : 0, totalAhorroApartado: 200, totalComprometido: 350 });
  });

  it("does not apply one card's fixed overlap to another card's debt", () => {
    const fijo: PagoFijo = { id: "fixed-payment", compromisoId: compromiso.id, descripcion: "Fijo", monto: 50, fecha: "2026-10-21",
      metodo: "tarjeta", periodicidad: "mensual", tarjetaId: tarjeta.id, estadoTarjeta: "contabilizada", referencia: "", notas: "" };
    const result = calcular([compra(), compra({ id: "other-posted", tarjetaId: "second", monto: 100, estadoTarjeta: "contabilizada" })],
      { tarjetas: [tarjeta, { ...tarjeta, id: "second" }], pagosFijos: [fijo], pagos: [{ ...pago, monto: 50 }] });
    expect(result.banco).toMatchObject({ totalDeudaTarjetas: 100, totalSolapamientoTarjetas: 0 });
  });

  it("preserves a card credit balance when pending purchases project positive debt", () => {
    const tarjetas = [{ ...tarjeta, saldoInicial: -50 }];
    const before = calcular([], { tarjetas });
    const result = calcular([compra()], { tarjetas });
    expect(result.tarjeta).toMatchObject({ saldoActual: 0, creditoAFavor: 50, comprasPendientes: 75, saldoProyectado: 25, montoReservarCuenta: 0 });
    expect(result.tarjetas).toMatchObject({ totalSaldoActual: 0, totalCreditoAFavor: 50 });
    expect(result.banco).toEqual(before.banco);
  });

  it("preserves recalibration snapshots, savings, non-card expenses and budget quincena", () => {
    const incluido = compra({ id: "included", metodoPago: "debito", tarjetaId: null, estadoTarjeta: null, monto: 300 });
    const nuevo = { ...incluido, id: "new-debit", monto: 25, fecha: "2026-10-21" };
    const antiguo = { ...incluido, id: "old", fecha: "2026-09-30" };
    const banco = { ...cuenta, fechaSaldoInicial: "2026-10-10", gastosIncluidosEnSaldoInicial: [incluido.id] };
    const compromisos = [compromiso, { ...compromiso, id: "q1", monto: 999, quincenaPresupuestaria: 1 as const }];
    const before = calcular([incluido, nuevo, antiguo, contabilizada], { banco, compromisos });
    const result = calcular([incluido, nuevo, antiguo, contabilizada, compra()], { banco, compromisos });
    expect(result.banco).toEqual(before.banco);
    expect(result.banco).toMatchObject({ saldoActual: 1975, totalEgresosVariables: 25, totalReservasFijas: 150,
      totalAhorroApartado: 200, totalComprometido: 450, disponibleReal: 1525 });
    expect(ahorros).toEqual([{ apartado: 200, archivada: false }]);
    expect(banco.gastosIncluidosEnSaldoInicial).toEqual(["included"]);
  });

  it("preserves negative available cash rather than releasing savings or hiding a deficit", () => {
    const banco = { ...cuenta, saldoInicial: 400 };
    const before = calcular([contabilizada], { banco });
    const result = calcular([contabilizada, compra()], { banco });
    expect(result.banco).toEqual(before.banco);
    expect(result.banco).toMatchObject({ saldoActual: 400, totalComprometido: 450, disponibleReal: -50, faltanteReal: 50, totalAhorroApartado: 200 });
  });

  it("allows explicit projections to include pending purchases without changing today's available cash", () => {
    const gastos = [contabilizada, compra()];
    const current = calcular(gastos);
    const result = proyectarSaldoCuenta({ hoy: "2026-10-22", cuenta, resumenCuenta: current.banco,
      proximoCiclo: generarCiclosPago({ configuracion: { id: "income", fechaAncla: "2026-10-26", intervaloDias: 14 },
        fechaInicio: "2026-10-26", cantidad: 1, fechaReferencia: "2026-10-22" })[0],
      montoEstimado: 1000, ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [tarjeta], gastos, pagosTarjeta: [] });
    expect(result).toMatchObject({ saldoInicial: 2000, salidasPrevistas: 175, saldoAntesCobro: 1825 });
    expect(result.movimientos.find(movimiento => movimiento.tipo === "tarjeta")).toMatchObject({ monto: 175, detalle: expect.stringContaining("Saldo proyectado") });
    expect(current.banco).toMatchObject({ saldoActual: 2000, disponibleReal: 1550 });
  });

  it("preserves pending payment reservations independently of pending purchase amounts", () => {
    const pagos = [{ ...pago, monto: 60, estadoTarjeta: "pendiente" as const, origenFondos: "cuenta_externa" as const }];
    const before = calcular([], { pagos, fecha: fueraVentana });
    const result = calcular([compra({ monto: 500 })], { pagos, fecha: fueraVentana });
    // External pending payment reservations remain F-02 / TASK-004, outside this fix.
    expect(result.tarjeta).toMatchObject({ montoReservarCuenta: 60, pagosPendientes: 60 });
    expect(result.banco).toEqual(before.banco);
  });
});
