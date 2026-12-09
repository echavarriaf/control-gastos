import type { GastoVariable, PagoTarjeta } from "../types";
import { redondearMoneda as dinero } from "../credit-cards/money";
import { esFechaCalendarioValida } from "../expense-account/validation";
import { DIAS_ANTICIPACION_PAGO_TARJETA } from "../credit-card-payment-calendar";
import type { AsignacionCuota, CuotaPlan, DatosPlanCuotas, ImporteCuota, PlanCuotas } from "./types";

const componentes = ["principal", "interes", "comision"] as const;
const centavos = (n: number) => Math.round(n * 100);
export const totalCuota = (n: ImporteCuota) => dinero(n.principal + n.interes + n.comision);
const suma = <T>(items: T[], obtener: (item: T) => number) => dinero(items.reduce((n, item) => n + obtener(item), 0));
function exigir(condicion: unknown, mensaje: string): asserts condicion { if (!condicion) throw new Error(mensaje); }
function objeto(value: unknown): Record<string, unknown> {
  exigir(value && typeof value === "object" && !Array.isArray(value), "Datos de plan inválidos.");
  return value as Record<string, unknown>;
}
function campos(value: unknown, permitidos: string[]) {
  const r = objeto(value);
  exigir(Object.keys(r).length === permitidos.length && Object.keys(r).every(k => permitidos.includes(k)), "Campos del plan inválidos o incompletos.");
  return r;
}
function monto(n: unknown): asserts n is number {
  exigir(typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e9 && Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, "Los importes deben ser positivos o cero, con dos decimales.");
}
export function idCuotas(n: unknown): n is string { return typeof n === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(n); }
export function fechaReservaCuota(fecha: string): string {
  const [y, m, d] = fecha.split("-").map(Number);
  const date = new Date(y, m - 1, d - DIAS_ANTICIPACION_PAGO_TARJETA, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
const claves = ["tarjetaId", "descripcion", "estado", "origen", "gastoId", "principalOriginal", "capitalPendienteInicial", "fechaInicio", "fechaFotografia", "cuotasTotales", "cuotasCompletadasIniciales", "cuotasRestantesIniciales", "modelo", "tasaAnual", "convencionTasa", "frecuencia", "comisionPeriodica", "confirmadoEmisor", "interesesPagadosIniciales", "comisionesPagadasIniciales", "interesesContabilizadosPendientes", "comisionesContabilizadasPendientes", "pagosVerificados", "cuotas", "asignaciones", "cargos"];
export function validarPlanCuotas(input: unknown): DatosPlanCuotas {
  const r = campos(input, claves);
  exigir(idCuotas(r.tarjetaId) && (r.gastoId === null || idCuotas(r.gastoId)), "Referencia inválida.");
  exigir(typeof r.descripcion === "string" && r.descripcion.trim().length > 0 && r.descripcion.length <= 200, "Indica una descripción de hasta 200 caracteres.");
  exigir(["borrador", "activo", "cancelado"].includes(String(r.estado)) && ["compra", "saldo"].includes(String(r.origen)), "Estado u origen inválido.");
  exigir((r.origen === "compra") === (r.gastoId !== null), "Asocia una compra o selecciona saldo existente.");
  exigir(["sin_intereses", "amortizado", "cargo_fijo", "personalizado"].includes(String(r.modelo)) && ["nominal", "efectiva"].includes(String(r.convencionTasa)) && ["mensual", "quincenal", "semanal", "personalizada"].includes(String(r.frecuencia)), "Modelo financiero inválido.");
  for (const key of ["principalOriginal", "capitalPendienteInicial", "comisionPeriodica", "interesesPagadosIniciales", "comisionesPagadasIniciales", "interesesContabilizadosPendientes", "comisionesContabilizadasPendientes"]) monto(r[key]);
  exigir(typeof r.tasaAnual === "number" && Number.isFinite(r.tasaAnual) && r.tasaAnual >= 0 && r.tasaAnual <= 1000, "Tasa anual inválida.");
  exigir(typeof r.fechaInicio === "string" && esFechaCalendarioValida(r.fechaInicio) && typeof r.fechaFotografia === "string" && esFechaCalendarioValida(r.fechaFotografia) && r.fechaInicio <= r.fechaFotografia, "Revisa las fechas iniciales.");
  for (const key of ["cuotasTotales", "cuotasCompletadasIniciales", "cuotasRestantesIniciales"]) exigir(Number.isInteger(r[key]) && Number(r[key]) >= 0 && Number(r[key]) <= 600, "Número de cuotas inválido (máximo 600).");
  exigir(Number(r.cuotasTotales) > 0 && Number(r.cuotasTotales) === Number(r.cuotasCompletadasIniciales) + Number(r.cuotasRestantesIniciales), "Las cuotas completadas y restantes deben sumar el total.");
  exigir(Number(r.principalOriginal) > 0 && Number(r.capitalPendienteInicial) <= Number(r.principalOriginal), "Revisa el principal original y pendiente.");
  exigir(typeof r.confirmadoEmisor === "boolean" && (r.estado !== "activo" || r.confirmadoEmisor), "Confirma la fotografía y el calendario con información del emisor antes de activar.");
  exigir(Array.isArray(r.cuotas) && r.cuotas.length === r.cuotasRestantesIniciales, "Registra todas las cuotas restantes.");
  let anterior = "";
  r.cuotas.forEach((value, i) => {
    const c = campos(value, ["numero", "fecha", ...componentes]);
    exigir(c.numero === Number(r.cuotasCompletadasIniciales) + i + 1, "Numeración de cuotas inválida.");
    exigir(typeof c.fecha === "string" && esFechaCalendarioValida(c.fecha) && c.fecha >= String(r.fechaInicio) && c.fecha >= anterior, "Vencimientos inválidos o desordenados.");
    anterior = c.fecha;
    componentes.forEach(k => monto(c[k]));
  });
  exigir(centavos(suma(r.cuotas as CuotaPlan[], c => c.principal)) === centavos(Number(r.capitalPendienteInicial)), "El capital del calendario debe coincidir con el capital pendiente inicial.");
  exigir(Array.isArray(r.pagosVerificados) && r.pagosVerificados.length <= 1000, "Verificaciones de pagos inválidas.");
  const idsVerificados = new Set<string>();
  r.pagosVerificados.forEach(value => {
    const v = campos(value, ["pagoId", "monto", "fecha"]);
    exigir(idCuotas(v.pagoId) && !idsVerificados.has(v.pagoId) && typeof v.fecha === "string" && esFechaCalendarioValida(v.fecha.slice(0, 10)), "Verificación duplicada o inválida.");
    idsVerificados.add(v.pagoId); monto(v.monto);
  });
  exigir(Array.isArray(r.asignaciones) && r.asignaciones.length <= 1000 && Array.isArray(r.cargos) && r.cargos.length <= 1000, "Demasiadas referencias.");
  r.asignaciones.forEach(value => {
    const a = campos(value, ["pagoId", "cuota", "tipo", ...componentes]);
    exigir(idCuotas(a.pagoId) && ["cuota", "anticipado", "liquidacion"].includes(String(a.tipo)), "Asignación inválida.");
    exigir((a.tipo === "liquidacion" && a.cuota === 0) || (a.tipo !== "liquidacion" && (r.cuotas as CuotaPlan[]).some(c => c.numero === a.cuota)), "Selecciona la cuota exacta o liquidación completa.");
    componentes.forEach(k => monto(a[k])); exigir(totalCuota(a as unknown as AsignacionCuota) > 0, "La asignación debe tener importe.");
  });
  r.cargos.forEach(value => { const c = campos(value, ["gastoId", "tipo", "monto"]); exigir(idCuotas(c.gastoId) && ["interes", "comision"].includes(String(c.tipo)), "Cargo inválido."); monto(c.monto); exigir(Number(c.monto) > 0, "Cargo sin importe."); });
  exigir(r.estado !== "borrador" || (!(r.asignaciones as unknown[]).length && !(r.cargos as unknown[]).length), "Los borradores no pueden asignar pagos o cargos reales.");
  return { ...r, descripcion: r.descripcion.trim() } as unknown as DatosPlanCuotas;
}

export function simularCuotas(p: Pick<DatosPlanCuotas, "capitalPendienteInicial" | "cuotasRestantesIniciales" | "cuotasCompletadasIniciales" | "modelo" | "tasaAnual" | "convencionTasa" | "frecuencia" | "comisionPeriodica">, primerVencimiento: string): CuotaPlan[] {
  exigir(esFechaCalendarioValida(primerVencimiento) && p.cuotasRestantesIniciales > 0 && p.cuotasRestantesIniciales <= 600, "Revisa el primer vencimiento y las cuotas restantes.");
  exigir(p.modelo !== "personalizado" && p.frecuencia !== "personalizada", "Introduce el calendario del emisor para un plan personalizado.");
  const periodos = { mensual: 12, quincenal: 24, semanal: 52 }[p.frecuencia];
  const tasa = p.modelo === "amortizado" ? p.convencionTasa === "nominal" ? p.tasaAnual / 100 / periodos : Math.pow(1 + p.tasaAnual / 100, 1 / periodos) - 1 : 0;
  const n = p.cuotasRestantesIniciales;
  const pago = dinero(tasa ? p.capitalPendienteInicial * tasa / (1 - Math.pow(1 + tasa, -n)) : p.capitalPendienteInicial / n);
  let restante = dinero(p.capitalPendienteInicial);
  const [y, m, d] = primerVencimiento.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const interes = dinero(restante * tasa);
    const principal = i === n - 1 ? restante : dinero(Math.min(restante, Math.max(0, pago - interes)));
    restante = dinero(restante - principal);
    const date = p.frecuencia === "mensual" ? new Date(y, m - 1 + i, Math.min(d, new Date(y, m + i, 0).getDate()), 12) : new Date(y, m - 1, d + i * (p.frecuencia === "semanal" ? 7 : 15), 12);
    const fecha = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { numero: p.cuotasCompletadasIniciales + i + 1, fecha, principal, interes, comision: p.modelo === "cargo_fijo" ? p.comisionPeriodica : 0 };
  });
}

export function resumirPlan(p: PlanCuotas, pagos: PagoTarjeta[], gastos: GastoVariable[]) {
  const efectivas = p.asignaciones.filter(a => pagos.some(v => v.id === a.pagoId && v.tarjetaId === p.tarjetaId && v.estadoTarjeta !== "pendiente"));
  const principalPagado = suma(efectivas, a => a.principal);
  const liquidado = efectivas.some(a => a.tipo === "liquidacion");
  const cuotas = p.cuotas.map(c => {
    const asignadas = efectivas.filter(a => a.cuota === c.numero);
    const pendiente = Object.fromEntries(componentes.map(k => [k, liquidado ? 0 : dinero(Math.max(c[k] - suma(asignadas, a => a[k]), 0))])) as unknown as ImporteCuota;
    return { ...c, pendiente, restante: totalCuota(pendiente), fechaReserva: fechaReservaCuota(c.fecha) };
  });
  const capitalPendiente = dinero(p.capitalPendienteInicial - principalPagado);
  const cargoReal = (tipo: "interes" | "comision") => suma(p.cargos.filter(c => c.tipo === tipo && gastos.some(g => g.id === c.gastoId && g.estadoTarjeta !== "pendiente" && g.tarjetaId === p.tarjetaId && g.metodoPago === "tarjeta_credito")), c => c.monto);
  const interesesReales = dinero(p.interesesPagadosIniciales + p.interesesContabilizadosPendientes + cargoReal("interes"));
  const comisionesReales = dinero(p.comisionesPagadasIniciales + p.comisionesContabilizadasPendientes + cargoReal("comision"));
  const cargosPendientes = dinero(Math.max(0, p.interesesContabilizadosPendientes + p.comisionesContabilizadasPendientes + cargoReal("interes") + cargoReal("comision") - suma(efectivas, a => a.interes + a.comision)));
  return { capitalPendiente, interesesReales, comisionesReales, cargosPendientes,
    costoCalendario: suma(p.cuotas, c => c.interes + c.comision),
    costoEstimadoTotal: dinero(p.interesesPagadosIniciales + p.comisionesPagadasIniciales + suma(p.cuotas, c => c.interes + c.comision)),
    cuotas, cuotasCompletadas: p.cuotasCompletadasIniciales + cuotas.filter(c => c.restante === 0).length,
    cuotasRestantes: cuotas.filter(c => c.restante > 0).length,
    proxima: cuotas.find(c => c.restante > 0) ?? null, fin: cuotas.filter(c => c.restante > 0).at(-1)?.fecha ?? null };
}

/** Validate shared portions globally. Changes in linked records surface reconciliation instead of guessing issuer allocation. */
export function validarReferenciasPlanes(planes: PlanCuotas[], gastos: GastoVariable[], pagos: PagoTarjeta[], exigirContabilizados = false) {
  const usadosCompra = new Map<string, number>(), usadosPago = new Map<string, number>(), usadosCargo = new Map<string, number>();
  for (const p of planes.filter(p => p.estado === "activo")) {
    if (p.gastoId) {
      const g = gastos.find(g => g.id === p.gastoId && g.metodoPago === "tarjeta_credito" && g.tarjetaId === p.tarjetaId && g.estadoTarjeta !== "pendiente");
      exigir(g, "Una compra financiada falta o no está contabilizada. Corrige el plan o restaura el movimiento.");
      exigir(g.fecha.slice(0, 10) <= p.fechaFotografia, "La compra debe existir en la fecha de la fotografía.");
      usadosCompra.set(g.id, dinero((usadosCompra.get(g.id) ?? 0) + p.principalOriginal));
      exigir(usadosCompra.get(g.id)! <= dinero(g.monto), "Esa porción de la compra ya está financiada o excede su importe.");
    }
    for (const c of p.cargos) {
      const g = gastos.find(g => g.id === c.gastoId && g.metodoPago === "tarjeta_credito" && g.tarjetaId === p.tarjetaId && g.estadoTarjeta !== "pendiente");
      exigir(g, "Un cargo financiero falta o no está contabilizado. Concilia sus referencias.");
      exigir(g.fecha.slice(0, 10) >= p.fechaFotografia, "Los cargos anteriores deben incluirse en la fotografía, sin vincularlos otra vez.");
      usadosCargo.set(g.id, dinero((usadosCargo.get(g.id) ?? 0) + c.monto));
      exigir((usadosCargo.get(g.id)! + (usadosCompra.get(g.id) ?? 0)) <= dinero(g.monto), "Cargo financiero asignado más de una vez.");
    }
    for (const v of p.pagosVerificados) exigir(pagos.some(pago => pago.id === v.pagoId && pago.tarjetaId === p.tarjetaId), "Una verificación refiere a un pago eliminado o de otra tarjeta. Corrige su referencia.");
    for (const a of p.asignaciones) {
      const pago = pagos.find(v => v.id === a.pagoId && v.tarjetaId === p.tarjetaId);
      exigir(pago && (!exigirContabilizados || pago.estadoTarjeta !== "pendiente"), "Asocia un pago contabilizado de esta tarjeta. Una referencia requiere conciliación.");
      exigir(pago.fecha.slice(0, 10) >= p.fechaFotografia, "Los pagos anteriores a la fotografía no pueden amortizar otra vez su principal.");
      usadosPago.set(pago.id, dinero((usadosPago.get(pago.id) ?? 0) + totalCuota(a)));
      exigir(usadosPago.get(pago.id)! <= dinero(pago.monto), "El pago ya tiene ese importe asignado.");
    }
    const r = resumirPlan(p, pagos, gastos);
    exigir(r.capitalPendiente >= 0, "La amortización supera el principal pendiente.");
    const efectivas = p.asignaciones.filter(a => pagos.some(v => v.id === a.pagoId && v.estadoTarjeta !== "pendiente"));
    exigir(suma(efectivas, a => a.interes) <= dinero(r.interesesReales - p.interesesPagadosIniciales) && suma(efectivas, a => a.comision) <= dinero(r.comisionesReales - p.comisionesPagadasIniciales), "Vincula los intereses y comisiones realmente contabilizados antes de asignarles el pago. No se pueden pagar otra vez los costes históricos de la fotografía.");
    const interesRealPendiente = dinero(r.interesesReales - p.interesesPagadosIniciales - suma(efectivas, a => a.interes));
    const comisionRealPendiente = dinero(r.comisionesReales - p.comisionesPagadasIniciales - suma(efectivas, a => a.comision));
    exigir(interesRealPendiente <= suma(r.cuotas, c => c.pendiente.interes) && comisionRealPendiente <= suma(r.cuotas, c => c.pendiente.comision), "El cargo financiero pendiente no está cubierto por el calendario confirmado. Corrige el calendario o desvincula el cargo para conservarlo como deuda ordinaria.");
    exigir(efectivas.filter(a => a.tipo === "liquidacion").length <= 1, "Solo puede existir una liquidación efectiva.");
    if (efectivas.some(a => a.tipo === "liquidacion")) exigir(r.capitalPendiente === 0 && r.cargosPendientes === 0, "La liquidación debe amortizar exactamente el principal restante confirmado por el emisor.");
    for (const c of p.cuotas) for (const k of componentes) exigir(suma(efectivas.filter(a => a.cuota === c.numero), a => a[k]) <= c[k], "Una asignación supera el importe confirmado de su cuota. Corrige primero el calendario del emisor.");
  }
  for (const [id, n] of usadosCompra) exigir(n + (usadosCargo.get(id) ?? 0) <= (gastos.find(g => g.id === id)?.monto ?? 0), "Capital y cargos duplican la misma porción.");
}

/** Server-owned documents have no legacy predecessor; malformed data fails closed. */
export function normalizarPlanCuotas(id: string, data: Record<string, unknown>): PlanCuotas & { revision: number } {
  const { creadoEn: _creado, actualizadoEn: _actualizado, revision, ...resto } = data;
  void _creado; void _actualizado;
  exigir(idCuotas(id) && Number.isSafeInteger(revision) && Number(revision) >= 1, "Revisión del plan inválida.");
  return { id, ...validarPlanCuotas(resto), revision: Number(revision) };
}


export function verificarDistribucionPlan(p: PlanCuotas, pagos: PagoTarjeta[], gastos: GastoVariable[] = []) {
  if (p.estado !== "activo") return;
  const r = resumirPlan(p, pagos, gastos);
  const cerrado = r.capitalPendiente === 0 && r.cargosPendientes === 0 && r.cuotasRestantes === 0;
  for (const pago of pagos.filter(v => v.tarjetaId === p.tarjetaId && v.estadoTarjeta !== "pendiente" && v.fecha.slice(0, 10) >= p.fechaFotografia && (!cerrado || p.asignaciones.some(a => a.pagoId === v.id)))) {
    exigir(p.pagosVerificados.some(v => v.pagoId === pago.id && v.monto === dinero(pago.monto) && v.fecha === pago.fecha), "Concilia la distribución del pago «" + pago.concepto + "» en «" + p.descripcion + "», incluso si no se aplicó a este plan o ya estaba incluido en su fotografía. No se supone una asignación a deuda ordinaria.");
  }
}
