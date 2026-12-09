import type { ResumenTarjetaActual } from "../credit-cards/types";
import type { GastoVariable, PagoTarjeta } from "../types";
import type { PlanCuotas } from "./types";
import { resumirPlan, validarReferenciasPlanes, verificarDistribucionPlan } from "./domain";
import { redondearMoneda as dinero } from "../credit-cards/money";
import { calcularCalendarioPagoTarjeta, evaluarVentanaPagoTarjeta } from "../credit-card-payment-calendar";
import { retiroTarjetaPendiente } from "../card-payment-settlement";
import { pagoTarjetaSaleDeCuenta } from "../payment-origin";

export function aplicarPlanesCuotas(base: ResumenTarjetaActual, planes: PlanCuotas[], gastos: GastoVariable[], pagos: PagoTarjeta[], fecha: Date): ResumenTarjetaActual {
  const activos = planes.filter(p => p.tarjetaId === base.tarjeta.id && p.estado === "activo");
  if (!activos.length) return base;
  try {
    validarReferenciasPlanes(activos, gastos, pagos);
    activos.forEach(p => verificarDistribucionPlan(p, pagos, gastos));
    const hoy = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
    if (activos.some(p => p.fechaFotografia > hoy)) throw new Error("La fotografía inicial todavía no está vigente.");
    const estados = activos.map(p => resumirPlan(p, pagos, gastos));
    if (estados.every(r => r.capitalPendiente === 0 && r.cargosPendientes === 0 && r.cuotasRestantes === 0)) return base;
    const capital = dinero(estados.reduce((n, r) => n + r.capitalPendiente, 0));
    const cargos = dinero(estados.reduce((n, r) => n + r.cargosPendientes, 0));
    if (capital + cargos > dinero(base.saldoActual)) throw new Error("El principal y los cargos del plan superan el saldo oficial. Concilia las asignaciones o la fotografía del emisor.");
    const ordinario = dinero(Math.max(base.saldoActual - capital - cargos, 0));
    const ventana = evaluarVentanaPagoTarjeta({ calendario: calcularCalendarioPagoTarjeta(base.tarjeta.diaCorte, fecha), montoPagoTotal: ordinario, activa: base.tarjeta.activa });
    const cuotas = dinero(estados.reduce((n, r) => n + r.cuotas.filter(c => c.fechaReserva <= hoy).reduce((s, c) => s + c.restante, 0), 0));
    // Financed posted capital is removed before adding installments once. Contractual
    // future charges may fund a due installment but never increase official debt.
    const obligacion = base.tarjeta.activa ? dinero((ventana.requiereAccion ? ordinario : 0) + cuotas) : 0;
    const propios = pagos.filter(p => p.tarjetaId === base.tarjeta.id && pagoTarjetaSaleDeCuenta(p));
    const retiros = dinero(propios.filter(retiroTarjetaPendiente).reduce((n, p) => n + p.monto, 0));
    const enviados = dinero(propios.filter(p => p.estadoTarjeta === "pendiente").reduce((n, p) => n + p.monto, 0));
    return { ...base, montoPagoTotal: obligacion, montoReservarCuenta: dinero(retiros + Math.max(obligacion - enviados, 0)),
      corteCubierto: obligacion === 0, requierePagoAdicionalAntesCorte: false, saldoAdicionalAntesCorte: 0,
      financiacion: { capitalPendiente: capital, cargosContabilizadosPendientes: cargos, saldoOrdinario: ordinario, cuotaActual: cuotas, obligacionActual: obligacion, error: null } };
  } catch (e) {
    return { ...base, financiacion: { capitalPendiente: 0, cargosContabilizadosPendientes: 0, saldoOrdinario: base.saldoActual, cuotaActual: 0, obligacionActual: base.montoPagoTotal, error: e instanceof Error ? e.message : "Concilia los planes." } };
  }
}
