import { esFechaCalendarioValida } from "./budget/expense-account/validation";
export const fechaValida = esFechaCalendarioValida;
export function fechaLocalCalendario(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function fechaLocal(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(2000, 0, 1, 12); date.setFullYear(y, m - 1, d); return date;
}
export function desplazarDia(value: string, dias: number): string {
  const date = fechaLocal(value); date.setDate(date.getDate() + dias); return fechaLocalCalendario(date);
}
export function desplazarMes(value: string, meses: number): string {
  const date = fechaLocal(value), dia = date.getDate();
  date.setDate(1); date.setMonth(date.getMonth() + meses);
  const ultimo = new Date(date.getFullYear(), date.getMonth() + 1, 0, 12).getDate();
  date.setDate(Math.min(dia, ultimo)); return fechaLocalCalendario(date);
}
export function fechaPermitida(value: string, min?: string, max?: string): boolean {
  return fechaValida(value) && (!fechaValida(min) || value >= min) && (!fechaValida(max) || value <= max);
}
export function limitarFecha(value: string, min?: string, max?: string): string {
  const fecha = fechaValida(min) && value < min ? min : value;
  return fechaValida(max) && fecha > max ? max : fecha;
}
export function diasCalendario(value: string): string[] {
  const primero = `${value.slice(0, 7)}-01`;
  const inicio = desplazarDia(primero, -((fechaLocal(primero).getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => desplazarDia(inicio, i));
}
export function fechaTeclado(value: string, key: string, shift = false): string | null {
  switch (key) {
    case "ArrowLeft": return desplazarDia(value, -1);
    case "ArrowRight": return desplazarDia(value, 1);
    case "ArrowUp": return desplazarDia(value, -7);
    case "ArrowDown": return desplazarDia(value, 7);
    case "Home": return desplazarDia(value, -((fechaLocal(value).getDay() + 6) % 7));
    case "End": return desplazarDia(value, 6 - ((fechaLocal(value).getDay() + 6) % 7));
    case "PageUp": return desplazarMes(value, shift ? -12 : -1);
    case "PageDown": return desplazarMes(value, shift ? 12 : 1);
    default: return null;
  }
}
export function etiquetaFechaCalendario(value: string): string {
  return new Intl.DateTimeFormat("es", { dateStyle: "full" }).format(fechaLocal(value));
}
/** Geometry is separate from dates and never changes a financial value. */
export function posicionCalendario(anchor: { left: number; top: number; bottom: number }, viewport: { left: number; top: number; width: number; height: number }, height: number) {
  const margen = 12, width = Math.min(344, Math.max(0, viewport.width - 2 * margen));
  const maxHeight = Math.max(0, viewport.height - 2 * margen);
  const alto = Math.min(height, maxHeight);
  const bottom = viewport.top + viewport.height - margen;
  const debajo = anchor.bottom + 8;
  const top = debajo + alto <= bottom ? debajo : anchor.top - 8 - alto >= viewport.top + margen ? anchor.top - 8 - alto : viewport.top + margen;
  return { width, maxHeight, left: Math.max(viewport.left + margen, Math.min(anchor.left, viewport.left + viewport.width - width - margen)), top: Math.max(viewport.top + margen, Math.min(top, bottom - alto)) };
}
