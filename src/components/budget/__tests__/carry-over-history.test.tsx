import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, authorized: false }) }));
vi.mock("@/lib/firebase", () => ({ auth: { currentUser: null } }));
import { CarryOverHistory, CarryOverReportView } from "../CarryOverHistory";
import { crearHistorialArrastres } from "@/lib/reports/carry-over-report";
const limites = { comida: { mensual: 200, quincenal: 100 }, gas: { mensual: 100, quincenal: 50 } };
const ahora = "2026-11-08T12:00:00.000Z";
const opciones = { desde: "2026-10-01", hasta: "2026-11-08", categoria: "comida" as const, estimaciones: false, zonaHoraria: "UTC" };
const datos = { ahora, limitesActuales: limites, etapas: [{ desde: "2026-09-01T00:00:00.000Z", hasta: ahora, limites, eventoId: "config" }], gastos: [{ id: "a", datos: { fecha: "2026-10-01", monto: 150, categoria: "comida" } }] };

describe("Historical carry-over presentation and provenance", () => {
  it("distinguishes generated results from transferred balances using labels and signs", () => {
    const html = renderToStaticMarkup(<CarryOverReportView reporte={crearHistorialArrastres(datos, opciones)} />);
    for (const label of ["Excedentes generados", "Déficits generados", "Resultado neto generado", "Arrastre entrante aplicado", "Arrastre saliente aplicado", "Presupuesto original", "Presupuesto aplicado", "Saldo tras arrastre"]) expect(html).toContain(label);
    expect(html).toContain("+$100.00"); expect(html).toContain("-$50.00");
    expect(html).toContain('role="img"'); expect(html).toContain("Abierta provisional"); expect(html).toContain("no se transfieren como crédito");
  });
  it("shows unavailable metrics instead of silently substituting current budgets", () => {
    const html = renderToStaticMarkup(<CarryOverReportView reporte={crearHistorialArrastres({ ...datos, etapas: [] }, opciones)} />);
    expect(html).toContain("No disponible"); expect(html).toContain("Sin cobertura verificable"); expect(html).not.toContain("NaN");
    expect(html).not.toContain("Estimación solicitada — límites actuales");
  });
  it("places explicitly requested estimates in a separate metrics group", () => {
    const html = renderToStaticMarkup(<CarryOverReportView reporte={crearHistorialArrastres({ ...datos, etapas: [] }, { ...opciones, estimaciones: true })} />);
    expect(html).toContain("Reconstrucción documentada"); expect(html).toContain("Estimación solicitada — límites actuales"); expect(html).toContain("no acredita el presupuesto histórico");
  });
  it("does not render user reporting controls for an unauthorized session", () => expect(renderToStaticMarkup(<CarryOverHistory />)).toBe(""));
});
