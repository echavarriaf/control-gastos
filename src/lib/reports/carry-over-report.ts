import { calcularCarryOverQuincenal } from "@/lib/budget/carry-over";
import { asignarFechaAPresupuesto, obtenerCoberturaPresupuestaria } from "@/lib/budget/budget-periods";
import { normalizarCategoriaGasto } from "@/lib/budget/utils";
import { redondearMoneda as dinero } from "@/lib/budget/expense-account/utils";
import { esFechaCalendarioValida } from "@/lib/budget/expense-account/validation";
import { fechaDeExportacion, celdaCSV } from "@/lib/export/csv";
import { CATEGORIAS_REPORTE, type CalidadArrastre, type DetalleArrastre, type EtapaLimites, type HistorialArrastres, type MetricasArrastre, type OpcionesHistorialArrastres, type PeriodoArrastre } from "./carry-over-types";
import type { LimitesVariables, Quincena } from "@/lib/budget/types";

const MAX_QUINCENAS = 240;
export function validarOpcionesArrastres(params: URLSearchParams): OpcionesHistorialArrastres {
  const permitidos = ["desde", "hasta", "categoria", "estimaciones", "zonaHoraria"];
  for (const key of params.keys()) if (!permitidos.includes(key) || params.getAll(key).length !== 1) throw new Error("Filtro no admitido o duplicado.");
  const desde = params.get("desde"), hasta = params.get("hasta"), categoria = params.get("categoria") || "todas", estimaciones = params.get("estimaciones") || "0";
  if (!esFechaCalendarioValida(desde) || !esFechaCalendarioValida(hasta) || desde > hasta) throw new Error("Selecciona un intervalo válido.");
  if (!["todas", ...CATEGORIAS_REPORTE].includes(categoria)) throw new Error("Categoría de presupuesto inválida.");
  if (!["0", "1"].includes(estimaciones)) throw new Error("Selección de estimaciones inválida.");
  const zonaHoraria = params.get("zonaHoraria") || "America/New_York";
  try { if (zonaHoraria.length > 100) throw new Error(); new Intl.DateTimeFormat("en", { timeZone: zonaHoraria }); } catch { throw new Error("Zona horaria inválida."); }
  if (indice(hasta) - indice(desde) + 1 > MAX_QUINCENAS) throw new Error("Consulta hasta diez años por intervalo; se conserva todo el contexto anterior del arrastre.");
  return { desde, hasta, categoria: categoria as OpcionesHistorialArrastres["categoria"], estimaciones: estimaciones === "1", zonaHoraria };
}
function indice(fecha: string) { return Number(fecha.slice(0, 4)) * 24 + (Number(fecha.slice(5, 7)) - 1) * 2 + (Number(fecha.slice(8, 10)) > 15 ? 1 : 0); }
function periodoDeIndice(n: number) { return { periodo: `${String(Math.floor(n / 24)).padStart(4, "0")}-${String(Math.floor((n % 24) / 2) + 1).padStart(2, "0")}`, quincena: (n % 2 + 1) as Quincena }; }
export interface DatosReporteArrastres { gastos: Array<{ id: string; datos: Record<string, unknown> }>; etapas: EtapaLimites[]; limitesActuales: LimitesVariables; ahora: string; advertencias?: string[] }

export function crearHistorialArrastres(datos: DatosReporteArrastres, opciones: OpcionesHistorialArrastres): HistorialArrastres {
  const hoy = fechaDeExportacion(datos.ahora, opciones.zonaHoraria);
  if (!hoy) throw new Error("No se pudo determinar la fecha de consulta.");
  const categorias = CATEGORIAS_REPORTE.filter(k => opciones.categoria === "todas" || k === opciones.categoria);
  let invalidos = 0;
  const movimientos = datos.gastos.flatMap(({ datos: d }) => {
    if (d.categoria === null) return [];
    const categoria = normalizarCategoriaGasto(d.categoria);
    const fecha = fechaDeExportacion(d.fecha, opciones.zonaHoraria);
    const monto = typeof d.monto === "number" ? d.monto : typeof d.monto === "string" && d.monto.trim() ? Number(d.monto) : NaN;
    if (!categoria || !fecha || !Number.isFinite(monto) || monto < 0) { invalidos++; return []; }
    if (fecha > hoy) return [];
    // Date-only input delegates budget assignment to the same authoritative helper.
    const asignacion = asignarFechaAPresupuesto(fecha);
    if (!asignacion) { invalidos++; return []; }
    return [{ categoria, monto, periodo: asignacion.periodoPresupuestario, quincena: asignacion.quincenaPresupuestaria }];
  });
  const etapas = datos.etapas.map(e => ({ ...e, fechaDesde: fechaDeExportacion(e.desde, opciones.zonaHoraria), fechaHasta: fechaDeExportacion(e.hasta, opciones.zonaHoraria) }));
  const periodos: PeriodoArrastre[] = [];
  for (let n = indice(opciones.desde); n <= Math.min(indice(opciones.hasta), indice(hoy)); n++) {
    const { periodo, quincena } = periodoDeIndice(n);
    const cobertura = obtenerCoberturaPresupuestaria(periodo, quincena);
    if (!cobertura) continue;
    const referencia = cobertura.fin < hoy ? cobertura.fin : hoy;
    // A closing-day edit supersedes earlier values that day. Before coverage,
    // nothing silently falls back to today's budget.
    const etapa = etapas.find(e => e.fechaDesde <= referencia && (e.fechaHasta > referencia || (e.hasta === datos.ahora && referencia === hoy)));
    const inicial = etapas.find(e => e.fechaDesde < cobertura.inicio && e.fechaHasta > cobertura.inicio);
    const limites = etapa?.limites ?? (opciones.estimaciones ? datos.limitesActuales : null);
    const resultado = limites ? calcularCarryOverQuincenal({ movimientos, limites, periodoObjetivo: periodo, quincenaObjetivo: quincena }) : null;
    const detalles: DetalleArrastre[] = categorias.map(categoria => {
      const gasto = dinero(movimientos.filter(m => m.categoria === categoria && m.periodo === periodo && m.quincena === quincena).reduce((n, m) => n + m.monto, 0));
      const base = resultado?.[categoria];
      const noDisponible = !base || invalidos > 0;
      const cambios = new Set(etapas.filter(e => e.fechaDesde <= referencia && e.fechaHasta >= cobertura.inicio).map(e => e.limites[categoria].quincenal)).size > 1;
      return { categoria, calidad: noDisponible ? "no_disponible" : etapa ? "reconstruido" : "estimado",
        motivo: invalidos ? "Hay movimientos inválidos; no se presenta una reconstrucción completa." : !base ? "Sin límites históricos documentados para el cierre de esta quincena." : !etapa ? "Estimación explícita con límites actuales; no acredita el presupuesto histórico." : !inicial ? "Presupuesto al inicio no documentado. Cálculo con límite auditado al cierre y movimientos vigentes." : cambios ? "El límite cambió: el motor recalcula el arrastre anterior con el límite aplicable al cierre." : "Reconstruido con límite documentado al cierre y movimientos vigentes.",
        presupuestoOriginal: inicial ? dinero(inicial.limites[categoria].quincenal) : null,
        presupuestoBase: etapa && base ? dinero(base.limiteQuincenalBase) : opciones.estimaciones && base ? dinero(base.limiteQuincenalBase) : null,
        presupuestoAjustado: noDisponible ? null : dinero(base.limiteQuincenalEfectivo), gasto,
        generado: noDisponible ? null : dinero(base.limiteQuincenalBase - base.saldoQuincena),
        saldoTrasArrastre: noDisponible ? null : dinero(base.limiteQuincenalBase - base.consumoAjustadoQuincena),
        arrastreEntrante: noDisponible ? null : dinero(-base.excedenteAnterior), arrastreSaliente: noDisponible ? null : dinero(-base.excedenteSiguiente),
        disponible: noDisponible ? null : dinero(base.disponibleQuincena), cambioLimites: cambios, eventoId: etapa?.eventoId ?? null };
    });
    periodos.push({ id: `${periodo}-Q${quincena}`, periodo, quincena, ...cobertura, abierto: cobertura.fin >= hoy, detalles });
  }
  const advertencias = [
    "Se usan las quincenas presupuestarias vigentes; los ciclos de cobro son independientes. El filtro incluye quincenas completas que intersectan el intervalo, sin prorratear gastos ni límites.",
    "El gasto elegible procede de Comida/Gas, incluidas compras pendientes según el presupuesto vigente. No se suman pagos de tarjeta, ingresos ni cuotas futuras.",
    "Los sobrantes positivos no se transfieren como crédito. El arrastre aplicado por el motor representa excesos de gasto y se muestra negativo; no es un movimiento bancario.",
    "Reconstrucción con movimientos actualmente conservados: ediciones, eliminaciones y restauraciones pueden cambiar el histórico. No certifica fotografías pasadas ni cambios externos no auditados.",
    "Se reconstruye con límites documentados al cierre; el dashboard puede recalcular ese mismo período con límites actuales. El motor aplica el límite consultado a su contexto anterior: no se inventan transferencias para igualar filas cuando cambian los límites.",
    "No existe un registro independiente de transferencias históricas. Arrastre aplicado es la reconstrucción del importe que traslada el motor, no una confirmación histórica persistida.",
    ...(datos.advertencias ?? []),
  ];
  if (invalidos) advertencias.push(`${invalidos} movimientos con fecha, categoría o monto inválidos. El gasto visible solo incluye registros válidos; métricas y arrastres completos no disponibles.`);
  if (opciones.estimaciones) advertencias.push("Estimaciones solicitadas con límites actuales: se separan de las métricas reconstruidas.");
  return { opciones, hoy, periodos, reconstruidos: resumirHistorialArrastres(periodos, "reconstruido"), estimados: resumirHistorialArrastres(periodos, "estimado"), advertencias, coberturaLimitesDesde: etapas[0]?.fechaDesde ?? null };
}

export function resumirHistorialArrastres(periodos: PeriodoArrastre[], calidad: "reconstruido" | "estimado"): MetricasArrastre {
  const completos = periodos.filter(p => p.detalles.length && p.detalles.every(d => d.calidad === calidad && d.generado !== null && d.arrastreSaliente !== null));
  const detalles = completos.flatMap(p => p.detalles);
  const netos = completos.map(p => dinero(p.detalles.reduce((n, d) => n + (d.generado ?? 0), 0)));
  const netoGenerado = dinero(netos.reduce((n, v) => n + v, 0));
  const ultimo = completos.at(-1);
  return { periodos: completos.length, excluidos: periodos.length - completos.length,
    excedentesGenerados: completos.length ? dinero(detalles.reduce((n, d) => n + Math.max((d.generado ?? 0), 0), 0)) : null,
    deficitsGenerados: completos.length ? dinero(detalles.reduce((n, d) => n + Math.min((d.generado ?? 0), 0), 0)) : null, netoGenerado: completos.length ? netoGenerado : null,
    positivos: netos.filter(v => v > 0).length, negativos: netos.filter(v => v < 0).length, equilibrados: netos.filter(v => v === 0).length,
    promedio: completos.length ? dinero(netoGenerado / completos.length) : null,
    mayorExcedente: detalles.length ? Math.max(0, ...detalles.map(d => (d.generado ?? 0))) : null,
    mayorDeficit: detalles.length ? Math.min(0, ...detalles.map(d => (d.generado ?? 0))) : null,
    ultimoArrastre: ultimo ? dinero(ultimo.detalles.reduce((n, d) => n + (d.arrastreSaliente ?? 0), 0)) : null, ultimoPeriodo: ultimo?.id ?? null };
}
export function generarCSVArrastres(reporte: HistorialArrastres): string {
  const filas: Array<Array<string | number | null>> = [["Período", "Inicio", "Fin", "Estado", "Categoría", "Calidad", "Presupuesto original", "Presupuesto aplicado", "Arrastre entrante aplicado", "Presupuesto ajustado", "Gasto registrado válido", "Resultado generado", "Saldo tras arrastre", "Arrastre saliente aplicado", "Cambios de límite", "Límite de la información"]];
  for (const p of reporte.periodos) for (const d of p.detalles) filas.push([p.id, p.inicio, p.fin, p.abierto ? "Abierto provisional" : "Cerrado recalculado", d.categoria, d.calidad, d.presupuestoOriginal, d.presupuestoBase, d.arrastreEntrante, d.presupuestoAjustado, d.gasto, d.generado, d.saldoTrasArrastre, d.arrastreSaliente, d.cambioLimites ? "Sí" : "No", d.motivo]);
  return "\uFEFF" + filas.map(f => f.map(celdaCSV).join(",")).join("\r\n") + "\r\n";
}


export function resumirPeriodoArrastre(p: PeriodoArrastre): { neto: number | null; excedentes: number | null; deficits: number | null; calidad: CalidadArrastre } {
  const disponible = p.detalles.length > 0 && p.detalles.every(d => d.generado !== null && d.calidad !== "no_disponible");
  return { neto: disponible ? dinero(p.detalles.reduce((n, d) => n + (d.generado ?? 0), 0)) : null,
    excedentes: disponible ? dinero(p.detalles.reduce((n, d) => n + Math.max(d.generado ?? 0, 0), 0)) : null,
    deficits: disponible ? dinero(p.detalles.reduce((n, d) => n + Math.min(d.generado ?? 0, 0), 0)) : null,
    calidad: p.detalles.every(d => d.calidad === "reconstruido") ? "reconstruido" : p.detalles.every(d => d.calidad === "estimado") ? "estimado" : "no_disponible" };
}
