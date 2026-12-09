import { mismosDatosHistorial } from "@/lib/history/types";
import { normalizarCreadoEn } from "@/lib/budget/budget-data-normalizers";
import type { LimitesVariables } from "@/lib/budget/types";
import type { EtapaLimites } from "./carry-over-types";

export interface EventoLimites { id: string; version?: unknown; actorUid?: unknown; fecha?: unknown; antes?: unknown; despues?: unknown; accion?: unknown }
export function limitesDocumentados(value: unknown): LimitesVariables | null {
  if (!value || typeof value !== "object" || !("limites" in value)) return null;
  const limites = value.limites;
  if (!limites || typeof limites !== "object") return null;
  for (const k of ["comida", "gas"]) {
    if (!(k in limites)) return null;
    const categoria: unknown = Reflect.get(limites, k);
    if (!categoria || typeof categoria !== "object") return null;
    for (const campo of ["mensual", "quincenal"]) {
      if (!(campo in categoria)) return null;
      const n: unknown = Reflect.get(categoria, campo);
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
    }
  }
  return limites as LimitesVariables;
}
export function instanteHistorial(value: unknown): string {
  const texto = normalizarCreadoEn(value, "");
  if (!texto || !/T.*(?:Z|[+-]\d\d:\d\d)$/.test(texto)) return "";
  const fecha = new Date(texto); return Number.isFinite(fecha.getTime()) ? fecha.toISOString() : "";
}
/** Only the contiguous audited suffix anchored to the actual source is evidence.
 * A before-image proves a value at that edit, not how long it existed earlier. */
export function reconstruirEtapasLimites(actual: Record<string, unknown> | null, eventoActual: string | null, eventos: EventoLimites[], uid: string, ahora: string): EtapaLimites[] {
  if (!actual || !eventoActual || !limitesDocumentados(actual)) return [];
  const ordenados = eventos.map(e => ({ ...e, instante: instanteHistorial(e.fecha) })).filter(e => e.instante && e.instante <= ahora)
    .sort((a, b) => a.instante.localeCompare(b.instante) || a.id.localeCompare(b.id));
  const indice = ordenados.findIndex(e => e.id === eventoActual);
  if (indice < 0 || indice !== ordenados.length - 1) return [];
  const etapas: EtapaLimites[] = [];
  let siguiente: unknown = actual, hasta = ahora;
  for (let i = indice; i >= 0; i--) {
    const e = ordenados[i];
    if (e.version !== 1 || e.actorUid !== uid || !mismosDatosHistorial(e.despues, siguiente)) break;
    const limites = limitesDocumentados(e.despues);
    if (!limites || (e.antes === null ? e.accion !== "creado" : e.accion !== "editado")) break;
    etapas.unshift({ desde: e.instante, hasta, limites, eventoId: e.id });
    hasta = e.instante; siguiente = e.antes;
    if (e.antes === null) break;
  }
  return etapas;
}
