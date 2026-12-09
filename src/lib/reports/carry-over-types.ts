import type { CategoriaVariable, LimitesVariables, Quincena } from "@/lib/budget/types";
export const CATEGORIAS_REPORTE: CategoriaVariable[] = ["comida", "gas"];
export interface OpcionesHistorialArrastres { desde: string; hasta: string; categoria: CategoriaVariable | "todas"; estimaciones: boolean; zonaHoraria: string }
export interface EtapaLimites { desde: string; hasta: string; limites: LimitesVariables; eventoId: string }
export interface GastoReporte { id: string; categoria: CategoriaVariable; monto: number; fecha: string; periodo: string; quincena: Quincena }
export type CalidadArrastre = "reconstruido" | "estimado" | "no_disponible";
export interface DetalleArrastre {
  categoria: CategoriaVariable; calidad: CalidadArrastre; motivo: string;
  presupuestoOriginal: number | null; presupuestoBase: number | null; presupuestoAjustado: number | null;
  gasto: number; generado: number | null; saldoTrasArrastre: number | null;
  arrastreEntrante: number | null; arrastreSaliente: number | null;
  disponible: number | null; cambioLimites: boolean; eventoId: string | null;
}
export interface PeriodoArrastre {
  id: string; periodo: string; quincena: Quincena; inicio: string; fin: string; abierto: boolean;
  detalles: DetalleArrastre[];
}
export interface MetricasArrastre {
  periodos: number; excluidos: number; excedentesGenerados: number | null; deficitsGenerados: number | null; netoGenerado: number | null;
  positivos: number; negativos: number; equilibrados: number; promedio: number | null;
  mayorExcedente: number | null; mayorDeficit: number | null; ultimoArrastre: number | null; ultimoPeriodo: string | null;
}
export interface HistorialArrastres {
  opciones: OpcionesHistorialArrastres; hoy: string; periodos: PeriodoArrastre[];
  reconstruidos: MetricasArrastre; estimados: MetricasArrastre; advertencias: string[];
  coberturaLimitesDesde: string | null;
}
