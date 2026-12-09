import { describe, expect, it } from "vitest";
import { crearHistorialArrastres, generarCSVArrastres, validarOpcionesArrastres, type DatosReporteArrastres } from "../carry-over-report";
import { reconstruirEtapasLimites, type EventoLimites } from "../carry-over-history";
import type { OpcionesHistorialArrastres } from "../carry-over-types";

const limites = { comida: { mensual: 200, quincenal: 100 }, gas: { mensual: 100, quincenal: 50 } };
const ahora = "2026-12-02T12:00:00.000Z";
const opciones: OpcionesHistorialArrastres = { desde: "2026-10-01", hasta: "2026-11-30", categoria: "comida", estimaciones: false, zonaHoraria: "UTC" };
const gasto = (id: string, fecha: string, monto: unknown, categoria: unknown = "comida") => ({ id, datos: { fecha, monto, categoria } });
const datos = (overrides: Partial<DatosReporteArrastres> = {}): DatosReporteArrastres => ({ ahora, limitesActuales: limites, etapas: [{ desde: "2026-09-01T00:00:00.000Z", hasta: ahora, limites, eventoId: "created" }], gastos: [], ...overrides });
const reporte = (gastos: DatosReporteArrastres["gastos"] = [], opts: Partial<OpcionesHistorialArrastres> = {}, data: Partial<DatosReporteArrastres> = {}) => crearHistorialArrastres(datos({ gastos, ...data }), { ...opciones, ...opts });

describe("Historical carry-over report reuses the unchanged authoritative motor", () => {
  it("distinguishes independent generation, carry consumption and actual transferred excess", () => {
    const r = reporte([gasto("one", "2026-10-02", 150), gasto("two", "2026-10-20", 100), gasto("three", "2026-11-02", 50)]);
    expect(r.periodos.map(p => p.detalles[0].generado)).toEqual([-50, 0, 50, 100]);
    expect(r.periodos.map(p => p.detalles[0].arrastreEntrante)).toEqual([0, -50, -50, 0]);
    expect(r.periodos.map(p => p.detalles[0].arrastreSaliente)).toEqual([-50, -50, 0, 0]);
    expect(r.reconstruidos).toMatchObject({ excedentesGenerados: 150, deficitsGenerados: -50, netoGenerado: 100, positivos: 2, negativos: 1, equilibrados: 1, promedio: 25, ultimoArrastre: 0 });
    expect(r.periodos[2].detalles[0]).toMatchObject({ generado: 50, saldoTrasArrastre: 0, disponible: 0 });
  });
  it("never transfers consecutive positive balances as credit", () => {
    const r = reporte([gasto("one", "2026-10-02", 20)]);
    expect(r.periodos.every(p => p.detalles[0].arrastreEntrante === 0 && p.detalles[0].arrastreSaliente === 0)).toBe(true);
    expect(r.reconstruidos.netoGenerado).toBe(380);
  });
  it("does not sum successive carry-out balances as independently generated deficits", () => {
    const r = reporte([gasto("one", "2026-10-02", 200), gasto("two", "2026-10-20", 200), gasto("three", "2026-11-02", 200), gasto("four", "2026-11-20", 200)]);
    expect(r.periodos.map(p => p.detalles[0].arrastreSaliente)).toEqual([-100, -200, -300, -400]);
    expect(r.reconstruidos).toMatchObject({ deficitsGenerados: -400, netoGenerado: -400, ultimoArrastre: -400 });
  });
  it("preserves previous-period context when the filtered range starts later", () => {
    const r = reporte([gasto("one", "2026-10-02", 300)], { desde: "2026-11-01", hasta: "2026-11-15" });
    expect(r.periodos[0].detalles[0]).toMatchObject({ arrastreEntrante: -100, generado: 100, arrastreSaliente: 0 });
  });
  it("keeps independent category surpluses and deficits without cross-category carry allocation", () => {
    const r = reporte([gasto("gas", "2026-10-03", 150, "gas")], { hasta: "2026-10-15", categoria: "todas" });
    expect(r.reconstruidos).toMatchObject({ excedentesGenerados: 100, deficitsGenerados: -100, netoGenerado: 0, equilibrados: 1, ultimoArrastre: -100 });
    expect(r.periodos[0].detalles.map(d => d.arrastreSaliente)).toEqual([0, -100]);
  });
  it("uses real calendar budget boundaries, independently of an income's fourteen-day cadence", () => {
    const r = reporte([gasto("a", "2026-10-15", 20), gasto("b", "2026-10-16", 30), gasto("c", "2026-11-01", 40)]);
    expect(r.periodos.map(p => p.detalles[0].gasto)).toEqual([20, 30, 40, 0]);
    expect(r.periodos[0]).toMatchObject({ inicio: "2026-10-01", fin: "2026-10-15", id: "2026-10-Q1" });
  });
  it("includes whole intersected periods, preserves year boundaries and excludes future periods", () => {
    const r = reporte([gasto("a", "2026-12-01", 10)], { desde: "2026-11-29", hasta: "2027-01-31" });
    expect(r.periodos.map(p => p.id)).toEqual(["2026-11-Q2", "2026-12-Q1"]);
    expect(r.periodos[1]).toMatchObject({ abierto: true, fin: "2026-12-15" });
    expect(r.periodos[1].detalles[0].gasto).toBe(10);
  });
  it("never silently applies today's limits to historical periods without coverage", () => {
    const r = reporte([gasto("a", "2026-10-01", 10)], {}, { etapas: [] });
    expect(r.periodos[0].detalles[0]).toMatchObject({ gasto: 10, calidad: "no_disponible", presupuestoOriginal: null, presupuestoBase: null, generado: null, arrastreSaliente: null });
    expect(r.reconstruidos).toMatchObject({ periodos: 0, netoGenerado: null, promedio: null, ultimoArrastre: null });
    const estimado = reporte([], { estimaciones: true }, { etapas: [] });
    expect(estimado.estimados.periodos).toBe(4); expect(estimado.reconstruidos.periodos).toBe(0);
    expect(estimado.periodos[0].detalles[0]).toMatchObject({ calidad: "estimado", presupuestoOriginal: null, presupuestoBase: 100 });
  });
  it("reconstructs closing limits, preserves known starting limits and flags retroactive motor recalculation", () => {
    const nuevos = { ...limites, comida: { mensual: 160, quincenal: 80 } };
    const etapas = [{ desde: "2026-09-01T00:00:00.000Z", hasta: "2026-11-10T12:00:00.000Z", limites, eventoId: "one" }, { desde: "2026-11-10T12:00:00.000Z", hasta: ahora, limites: nuevos, eventoId: "two" }];
    const r = reporte([gasto("a", "2026-10-01", 150), gasto("b", "2026-10-16", 100), gasto("c", "2026-11-01", 50)], {}, { etapas });
    expect(r.periodos[1].detalles[0].arrastreSaliente).toBe(-50);
    expect(r.periodos[2].detalles[0]).toMatchObject({ presupuestoOriginal: 100, presupuestoBase: 80, cambioLimites: true, arrastreEntrante: -90, arrastreSaliente: -60, generado: 30 });
  });
  it("normalizes legacy category and monetary strings; pending purchases keep existing budget semantics", () => {
    const r = reporte([{ id: "legacy", datos: { fecha: "2026-10-01", monto: "25.50", categoria: "transporte", estadoTarjeta: "pendiente" } }, gasto("other", "2026-10-01", 500, null)], { categoria: "gas", hasta: "2026-10-15" });
    expect(r.periodos[0].detalles[0]).toMatchObject({ gasto: 25.5, generado: 24.5 });
  });
  it("fails closed for invalid historical amounts or dates, without creating synthetic transactions", () => {
    const input = datos({ gastos: [gasto("bad", "not-a-date", 10)] }); const before = structuredClone(input);
    const r = crearHistorialArrastres(input, opciones);
    expect(r.periodos.every(p => p.detalles.every(d => d.generado === null))).toBe(true);
    expect(input).toEqual(before); expect(r.advertencias.join(" ")).toMatch(/1 movimientos/);
  });
  it("updates reconstructed history after editing, deleting or restoring the current source once", () => {
    const base = gasto("one", "2026-10-01", 120);
    expect(reporte([base]).periodos[0].detalles[0].generado).toBe(-20);
    expect(reporte([{ ...base, datos: { ...base.datos, monto: 80 } }]).periodos[0].detalles[0].generado).toBe(20);
    expect(reporte([]).periodos[0].detalles[0].generado).toBe(100);
    expect(reporte([base]).periodos[0].detalles[0].generado).toBe(-20);
  });
  it("exports category periods with unknowns empty, explicit quality and no invented movement rows", () => {
    const csv = generarCSVArrastres(reporte([], {}, { etapas: [] }));
    expect(csv.startsWith("\uFEFF")).toBe(true); expect(csv).toContain('"no_disponible"'); expect(csv).toContain('"2026-10-Q1"'); expect(csv).not.toContain("Movimiento ID");
  });
  it.each(["desde=2026-02-30&hasta=2026-03-01", "desde=2026-10-01&hasta=2026-09-01", "desde=2026-01-01&hasta=2026-12-31&categoria=other", "desde=2026-01-01&hasta=2026-12-31&zonaHoraria=Invalid/Zone", "desde=2000-01-01&hasta=2026-12-31"])("rejects invalid filters %s", params => expect(() => validarOpcionesArrastres(new URLSearchParams(params))).toThrow());
});

describe("Audited configuration evidence never fabricates missing history", () => {
  const original = { limites, actualizadoEn: "2026-09-01T00:00:00.000Z" };
  const nuevo = { limites: { ...limites, comida: { mensual: 300, quincenal: 150 } }, actualizadoEn: "2026-11-01T00:00:00.000Z" };
  const eventos: EventoLimites[] = [{ id: "a", version: 1, actorUid: "owner", fecha: original.actualizadoEn, accion: "creado", antes: null, despues: original }, { id: "b", version: 1, actorUid: "owner", fecha: nuevo.actualizadoEn, accion: "editado", antes: original, despues: nuevo }];
  it("walks the contiguous chain anchored to the exact current source and pointer", () => expect(reconstruirEtapasLimites(nuevo, "b", eventos, "owner", ahora)).toHaveLength(2));
  it("does not backdate the before-image of an initial observed edit", () => expect(reconstruirEtapasLimites(nuevo, "b", [eventos[1]], "owner", ahora).map(e => e.desde)).toEqual([nuevo.actualizadoEn]));
  it("rejects missing pointer, stale current source, other actors and non-v1 history", () => {
    expect(reconstruirEtapasLimites(nuevo, null, eventos, "owner", ahora)).toEqual([]);
    expect(reconstruirEtapasLimites({ ...nuevo, extra: true }, "b", eventos, "owner", ahora)).toEqual([]);
    expect(reconstruirEtapasLimites(nuevo, "b", eventos, "other", ahora)).toEqual([]);
    expect(reconstruirEtapasLimites(nuevo, "b", [{ ...eventos[1], version: undefined }], "owner", ahora)).toEqual([]);
  });
});
