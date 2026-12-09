import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { InstallmentPlans } from "../InstallmentPlans";
import { installmentCard, plan, purchase } from "@/lib/budget/__tests__/installment-fixtures";
import type { InstallmentPlansController } from "@/hooks/useInstallmentPlans";
function render(estado: "activo" | "borrador" | "cancelado", extra: Partial<InstallmentPlansController> = {}) {
  const controller: InstallmentPlansController = { scope: "owner", planes: [{ ...plan({ estado }), revision: 1 }], cargando: false, errorCarga: null, error: null, guardando: false, guardar: vi.fn(), reintentar: vi.fn(), ...extra };
  return renderToStaticMarkup(<InstallmentPlans controller={controller} tarjetas={[installmentCard]} gastos={[purchase()]} pagos={[]} pagosFijos={[]} />);
}
describe("Installment plan presentation", () => {
  it.each(["activo", "borrador", "cancelado"] as const)("exposes %s without hiding original principal, dates or cost provenance", estado => {
    const html = render(estado);
    for (const label of ["Planes de cuotas", "Principal original", "Principal pendiente del plan", "Cuotas completadas / restantes", "Próxima cuota", "Coste total estimado", "realmente contabilizados", "Fotografía inicial confirmada"]) expect(html).toContain(label);
    expect(html).toContain("Vence"); expect(html).toContain("2026-11-20");
  });
  it("labels simulations as excluded from official financial calculations", () => {
    const html = render("borrador"); expect(html).toContain("Borrador / simulación");
    // Confirmation is a property of provenance; the saved draft remains excluded regardless.
    expect(html).toContain("no crea deuda ni retira dinero");
  });
  it("reports loading and errors without pretending there are no plans", () => {
    expect(render("activo", { cargando: true })).toContain("Cargando planes");
    expect(render("activo", { error: "Datos no verificados" })).toContain('role="alert"');
  });
});
