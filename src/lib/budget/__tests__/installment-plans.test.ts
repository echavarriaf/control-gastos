import { describe, expect, it } from "vitest";
import { fechaReservaCuota, resumirPlan, simularCuotas, validarPlanCuotas, validarReferenciasPlanes, verificarDistribucionPlan } from "../installments/domain";
import { aplicarPlanesCuotas } from "../installments/summary";
import { crearResumenTarjeta } from "../credit-cards/summary";
import { crearResumenTarjetas } from "../credit-cards/aggregate";
import { calcularResumenCuentaGastos, type CuentaGastos } from "../expense-account";
import { generarCiclosPago } from "../pay-cycles";
import { proyectarSaldoCuenta } from "../cash-flow-projection";
import { installmentCard as card, payment, plan, planData, purchase } from "./installment-fixtures";
const asignacion = { pagoId: "payment", cuota: 1, tipo: "cuota" as const, principal: 100, interes: 0, comision: 0 };
const date = (d: number) => new Date(2026, 10, d, 12);
const cuenta: CuentaGastos = { id: "cuenta-gastos", nombre: "Banco", saldoInicial: 2000, fechaSaldoInicial: "2026-11-01", activa: true, ingresosIncluidosEnSaldoInicial: [], gastosIncluidosEnSaldoInicial: [], pagosTarjetaIncluidosEnSaldoInicial: [], pagosFijosIncluidosEnSaldoInicial: [] };
const proximoCiclo = generarCiclosPago({ configuracion: { id: "ingresoPrincipal", fechaAncla: "2026-11-22", intervaloDias: 14 }, fechaInicio: "2026-11-22", cantidad: 1, fechaReferencia: "2026-11-08" })[0];
const summary = (p = plan(), payments = [payment({ estadoTarjeta: "pendiente" })], day = 16, gastos = [purchase({ estadoTarjeta: "pendiente" })]) => aplicarPlanesCuotas(crearResumenTarjeta(card, gastos, [], payments, date(day)), [p], gastos, payments, date(day));

describe("Installment financing and accounting invariants", () => {
  it.each(["sin_intereses", "amortizado", "cargo_fijo"] as const)("simulates %s and reconciles every principal cent including final adjustment", modelo => {
    const p = planData({ modelo, tasaAnual: 21, comisionPeriodica: 3, capitalPendienteInicial: 100.01, cuotasRestantesIniciales: 3 });
    const cuotas = simularCuotas(p, "2026-01-31");
    expect(Math.round(cuotas.reduce((n, c) => n + c.principal, 0) * 100)).toBe(10001);
    expect(cuotas.map(c => c.fecha)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(cuotas[0].interes > 0).toBe(modelo === "amortizado");
    expect(cuotas[0].comision).toBe(modelo === "cargo_fijo" ? 3 : 0);
  });
  it("uses an explicit nominal or effective rate and never guesses a custom issuer formula", () => {
    const p = planData({ modelo: "amortizado", tasaAnual: 24 });
    expect(simularCuotas(p, "2026-11-01")[0].interes).toBe(20);
    expect(simularCuotas({ ...p, convencionTasa: "efectiva" }, "2026-11-01")[0].interes).toBe(18.09);
    expect(() => simularCuotas({ ...p, modelo: "personalizado" }, "2026-11-01")).toThrow(/calendario del emisor/);
  });
  it("accepts custom issuer amounts and initial paid installments without inventing payments", () => {
    const p = plan({ principalOriginal: 1500, capitalPendienteInicial: 1000, cuotasTotales: 15, cuotasCompletadasIniciales: 5, modelo: "personalizado", interesesPagadosIniciales: 20,
      cuotas: planData().cuotas.map(c => ({ ...c, numero: c.numero + 5, interes: 2.25 })) });
    const { id: _, ...data } = p; void _;
    expect(validarPlanCuotas(data)).toEqual(data);
    expect(resumirPlan(p, [], [])).toMatchObject({ capitalPendiente: 1000, cuotasCompletadas: 5, cuotasRestantes: 10, interesesReales: 20, costoEstimadoTotal: 42.5 });
  });
  it.each([{ principalOriginal: -1 }, { capitalPendienteInicial: 1000.001 }, { confirmadoEmisor: false }, { cuotasRestantesIniciales: 9 }, { fechaFotografia: "2026-02-30" }, { cuotas: [] }])("rejects invalid financial schema %j", cambios => expect(() => validarPlanCuotas(planData(cambios))).toThrow());
  it("rejects schema injection and a pending purchase, while accepting historical posted purchases", () => {
    expect(() => validarPlanCuotas({ ...planData(), creadoEn: "replace" })).toThrow();
    const p = plan({ origen: "compra", gastoId: "purchase" });
    expect(() => validarReferenciasPlanes([p], [purchase({ estadoTarjeta: "pendiente" })], [])).toThrow(/contabilizada/);
    expect(() => validarReferenciasPlanes([p], [purchase({ estadoTarjeta: undefined })], [])).not.toThrow();
  });
  it("prevents overlapping financed portions across simultaneous plans, including costs", () => {
    const a = plan({ origen: "compra", gastoId: "purchase", principalOriginal: 600 });
    const b = plan({ id: "two", origen: "compra", gastoId: "purchase", principalOriginal: 400 });
    expect(() => validarReferenciasPlanes([a, b], [purchase()], [])).not.toThrow();
    expect(() => validarReferenciasPlanes([a, { ...b, principalOriginal: 400.01 }], [purchase()], [])).toThrow(/porción/);
    expect(() => validarReferenciasPlanes([a, { ...b, cargos: [{ gastoId: "purchase", tipo: "interes", monto: 1 }] }], [purchase()], [])).toThrow();
  });
  it.each(["cuenta_gastos", "cuenta_externa"] as const)("amortizes only explicit posted payments from %s independently of bank state", origenFondos => {
    const p = plan({ asignaciones: [asignacion] });
    for (const estadoBanco of ["pendiente", "completado"] as const) {
      expect(resumirPlan(p, [payment({ origenFondos, estadoBanco })], []).capitalPendiente).toBe(900);
      expect(resumirPlan(p, [payment({ origenFondos, estadoBanco, estadoTarjeta: "pendiente" })], []).capitalPendiente).toBe(1000);
    }
    expect(resumirPlan(plan(), [payment({ origenFondos })], []).capitalPendiente).toBe(1000);
  });
  it("limits total allocations across plans and blocks references to deleted, reduced or another card's payments", () => {
    const p = plan({ asignaciones: [asignacion] });
    expect(() => validarReferenciasPlanes([p, { ...p, id: "second" }], [], [payment()])).toThrow(/asignado/);
    for (const pagos of [[], [payment({ monto: 99 })], [payment({ tarjetaId: "other" })]]) expect(() => validarReferenciasPlanes([p], [], pagos)).toThrow();
  });
  it("separates actual posted costs from estimates and does not add linked charges to debt again", () => {
    const p = plan({ cargos: [{ gastoId: "fee", tipo: "interes", monto: 5 }], cuotas: planData().cuotas.map(c => ({ ...c, interes: 5 })) });
    expect(resumirPlan(p, [], [purchase({ id: "fee", monto: 5 })])).toMatchObject({ interesesReales: 5, costoCalendario: 50, cargosPendientes: 5 });
    const gastos = [purchase({ id: "fee", monto: 5 })];
    const base = crearResumenTarjeta(card, gastos, [], [], date(16));
    const r = aplicarPlanesCuotas(base, [p], gastos, [], date(16));
    expect(r.saldoActual).toBe(1005);
    expect(r.montoReservarCuenta).toBe(105);
  });
  it("handles partial installments, explicit early allocation and confirmed full payoff, then state reversal", () => {
    const p = plan({ asignaciones: [{ ...asignacion, principal: 40, tipo: "anticipado" }] });
    expect(resumirPlan(p, [payment()], []).proxima?.restante).toBe(60);
    const liquidado = { ...p, asignaciones: [...p.asignaciones, { ...asignacion, pagoId: "payoff", cuota: 0, tipo: "liquidacion" as const, principal: 960 }] };
    const pagos = [payment(), payment({ id: "payoff", monto: 960 })];
    expect(() => validarReferenciasPlanes([liquidado], [], pagos)).not.toThrow();
    expect(resumirPlan(liquidado, pagos, [])).toMatchObject({ capitalPendiente: 0, cuotasRestantes: 0, cuotasCompletadas: 10 });
    expect(resumirPlan(liquidado, [pagos[0], { ...pagos[1], estadoTarjeta: "pendiente" }], []).capitalPendiente).toBe(960);
    expect(() => validarReferenciasPlanes([{ ...liquidado, asignaciones: [{ ...liquidado.asignaciones[1], principal: 950 }] }], [], pagos)).toThrow(/liquidación/);
  });
  it("reserves confirmed installments exactly five local calendar days before due, including month/year/DST", () => {
    expect(fechaReservaCuota("2027-01-02")).toBe("2026-12-28");
    expect(fechaReservaCuota("2026-03-10")).toBe("2026-03-05");
    expect(summary(plan(), [], 14).montoReservarCuenta).toBe(0);
    expect(summary(plan(), [], 15).montoReservarCuenta).toBe(100);
    expect(summary(plan(), [], 25).montoReservarCuenta).toBe(100);
  });
  it("substitutes financed capital rather than duplicating the normal card-window obligation", () => {
    const r = summary(plan(), [], 8);
    expect(r).toMatchObject({ saldoActual: 1000, montoReservarCuenta: 0, montoPagoTotal: 0 });
    const gastos = [purchase({ monto: 80 })];
    expect(summary(plan(), [], 8, gastos)).toMatchObject({ saldoActual: 1080, montoReservarCuenta: 80 });
    expect(summary(plan(), [], 16, gastos)).toMatchObject({ saldoActual: 1080, montoReservarCuenta: 100 });
  });
  it("keeps drafts and cancelled associations outside every official calculation", () => {
    const base = crearResumenTarjeta(card, [], [], [], date(8));
    for (const estado of ["borrador", "cancelado"] as const) expect(aplicarPlanesCuotas(base, [plan({ estado })], [], [], date(8))).toBe(base);
  });
  it("preserves pending own withdrawals and avoids funding them twice without inventing amortization", () => {
    expect(summary(plan(), [payment({ estadoTarjeta: "pendiente" })], 16)).toMatchObject({ saldoActual: 1000, montoReservarCuenta: 100, financiacion: { capitalPendiente: 1000 } });
    expect(summary(plan(), [payment({ estadoTarjeta: "pendiente", estadoBanco: "completado" })], 16).montoReservarCuenta).toBe(0);
    expect(summary(plan(), [payment({ estadoTarjeta: "pendiente", origenFondos: "cuenta_externa" })], 16).montoReservarCuenta).toBe(100);
  });
  it("flags unallocated balance reduction instead of silently assigning general payments", () => {
    expect(summary(plan(), [payment()], 16).financiacion?.error).toMatch(/Concilia/);
  });
  it("keeps bank recalibration and savings, changes reserves only and preserves negative available money", () => {
    const planes = [plan()]; const fecha = date(16);
    const tarjetas = crearResumenTarjetas({ tarjetas: [card], gastos: [], pagosFijos: [], pagos: [], planes }, fecha);
    const banco = calcularResumenCuentaGastos({ ...cuenta, saldoInicial: 50 }, [], [], [], [], [], tarjetas.resumenes.map(r => ({ tarjetaId: r.tarjeta.id, montoReservarCuenta: r.montoReservarCuenta })), 2, fecha);
    expect(banco).toMatchObject({ saldoActual: 50, totalDeudaTarjetas: 100, disponibleReal: -50 });
  });
  it("projects only eligible future installments plus ordinary debt, never full financed debt again", () => {
    const result = proyectarSaldoCuenta({ hoy: "2026-11-08", cuenta, resumenCuenta: { saldoActual: 2000 }, proximoCiclo, montoEstimado: 1000, ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [card], gastos: [purchase({ monto: 25 })], pagosTarjeta: [], planes: [plan()] });
    expect(result.salidasPrevistas).toBe(125);
    expect(result.movimientos.filter(m => m.tipo === "tarjeta").map(m => [m.fecha, m.monto])).toEqual([["2026-11-08", 25], ["2026-11-15", 100]]);
  });
  it("forecasts independent own withdrawal once and excludes external cash even when issuer pending", () => {
    for (const origenFondos of ["cuenta_gastos", "cuenta_externa"] as const) {
      const r = proyectarSaldoCuenta({ hoy: "2026-11-08", cuenta, resumenCuenta: { saldoActual: 2000 }, proximoCiclo, montoEstimado: 1000, ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [card], gastos: [], pagosTarjeta: [payment({ fecha: "2026-11-08", estadoTarjeta: "pendiente", origenFondos })], planes: [plan()] });
      expect(r.salidasPrevistas).toBe(origenFondos === "cuenta_gastos" ? 100 : 0);
    }
  });
  it("requires posted financing charges before allocating cost payments and excludes already-paid snapshot costs", () => {
    const p = plan({ interesesPagadosIniciales: 50, cuotas: planData().cuotas.map(c => ({ ...c, interes: 5 })), asignaciones: [{ ...asignacion, interes: 5 }] });
    expect(() => validarReferenciasPlanes([p], [], [payment({ monto: 105 })])).toThrow(/realmente contabilizados/);
    const conCargo = { ...p, cargos: [{ gastoId: "fee", tipo: "interes" as const, monto: 5 }] };
    expect(() => validarReferenciasPlanes([conCargo], [purchase({ id: "fee", monto: 5 })], [payment({ monto: 105 })])).not.toThrow();
    expect(resumirPlan(conCargo, [payment({ monto: 105 })], [purchase({ id: "fee", monto: 5 })])).toMatchObject({ interesesReales: 55, cargosPendientes: 0 });
  });
  it("never replays payments preceding the initial snapshot", () => {
    const p = plan({ fechaFotografia: "2026-11-17", asignaciones: [asignacion] });
    expect(() => validarReferenciasPlanes([p], [], [payment()])).toThrow(/anteriores/);
  });
  it("does not use a future pending transfer to fund an earlier installment projection", () => {
    const r = proyectarSaldoCuenta({ hoy: "2026-11-08", cuenta, resumenCuenta: { saldoActual: 2000 }, proximoCiclo, montoEstimado: 1000, ingresos: [], compromisos: [], pagosFijos: [], tarjetas: [card], gastos: [], pagosTarjeta: [payment({ fecha: "2026-11-21", estadoTarjeta: "pendiente", origenFondos: "cuenta_externa" })], planes: [plan()] });
    expect(r.salidasPrevistas).toBe(100);
  });

  it("requires explicit verification even if a general payment fits entirely within ordinary debt", () => {
    const gastos = [purchase({ monto: 500 })]; const pagos = [payment()];
    const base = crearResumenTarjeta(card, gastos, [], pagos, date(16));
    expect(aplicarPlanesCuotas(base, [plan()], gastos, pagos, date(16)).financiacion?.error).toMatch(/distribución/);
    const confirmado = plan({ pagosVerificados: [{ pagoId: "payment", monto: 100, fecha: "2026-11-16" }] });
    expect(aplicarPlanesCuotas(base, [confirmado], gastos, pagos, date(16))).toMatchObject({ saldoActual: 1400, financiacion: { capitalPendiente: 1000, saldoOrdinario: 400, error: null } });
  });
  it("invalidates prior distribution proof when a posted payment amount or date changes", () => {
    const p = plan({ pagosVerificados: [{ pagoId: "payment", monto: 100, fecha: "2026-11-16" }] });
    expect(() => verificarDistribucionPlan(p, [payment()])).not.toThrow();
    expect(() => verificarDistribucionPlan(p, [payment({ monto: 110 })])).toThrow(/distribución/);
    expect(() => verificarDistribucionPlan(p, [payment({ fecha: "2026-11-17" })])).toThrow(/distribución/);
  });

  it("keeps completed initial plans out of subsequent ordinary payment obligations", () => {
    const p = plan({ capitalPendienteInicial: 0, cuotasTotales: 10, cuotasCompletadasIniciales: 10, cuotasRestantesIniciales: 0, cuotas: [] });
    const base = crearResumenTarjeta(card, [], [], [payment()], date(16));
    expect(aplicarPlanesCuotas(base, [p], [], [payment()], date(16))).toBe(base);
  });

  it("never defers an actual posted finance charge that is absent from the confirmed installment schedule", () => {
    const p = plan({ cargos: [{ gastoId: "fee", tipo: "comision", monto: 10 }] });
    const gastos = [purchase({ id: "fee", monto: 10 })];
    expect(() => validarReferenciasPlanes([p], gastos, [])).toThrow(/calendario confirmado/);
    const base = crearResumenTarjeta(card, gastos, [], [], date(8));
    expect(aplicarPlanesCuotas(base, [p], gastos, [], date(8)).financiacion?.error).toMatch(/calendario confirmado/);
    const corregido = { ...p, cuotas: p.cuotas.map((c, i) => ({ ...c, comision: i === 0 ? 10 : 0 })) };
    expect(() => validarReferenciasPlanes([corregido], gastos, [])).not.toThrow();
  });

});
