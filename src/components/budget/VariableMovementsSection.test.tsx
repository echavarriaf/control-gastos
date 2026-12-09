import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VariableMovementsSection } from "./VariableMovementsSection";
import type { Movimiento } from "@/lib/budget/types";

const compra: Movimiento = { tipo: "gasto", id: "purchase", concepto: "Compra", monto: 75, fecha: "2026-11-08",
  creadoEn: "2026-11-08T12:00:00Z", categoria: null, metodoPago: "tarjeta_credito", tarjetaId: "card", estadoTarjeta: "pendiente" };
const pago: Movimiento = { tipo: "pago", id: "payment", concepto: "Pago", monto: 40, fecha: "2026-11-08",
  creadoEn: "2026-11-08T12:00:00Z", categoria: "general", tarjetaId: "card", estadoTarjeta: "pendiente",
  estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-08", origenFondos: "cuenta_externa" };
type Props = Parameters<typeof VariableMovementsSection>[0];
function html(movimientos = [compra], overrides: Partial<Props> = {}) {
  return renderToStaticMarkup(<VariableMovementsSection movimientos={movimientos} movimientosDeQuincena={movimientos}
    tarjetas={[]} quincenaSeleccionada={1} eliminandoMovimientoId={null} actualizandoMovimientoId={null}
    confirmandoMovimientoId={null} guardandoMovimiento={false} onEditar={vi.fn()} onEliminar={vi.fn()} onConfirmar={vi.fn()} {...overrides} />);
}

describe("One-click issuer confirmation", () => {
  it("shows an explicit accessible action beside a pending card purchase", () => {
    expect(html()).toContain('aria-label="Contabilizar Compra"');
    expect(html()).toContain("no cambia el retiro bancario");
    expect(html()).toContain('aria-label="Editar Compra"');
  });
  it("allows external payments already withdrawn while retaining their bank labels", () => {
    const markup = html([pago]);
    expect(markup).toContain('aria-label="Contabilizar Pago"');
    expect(markup).toContain("Completado (2026-11-08)");
    expect(markup).toContain("externa");
  });
  it.each([
    { ...compra, estadoTarjeta: "contabilizada" as const },
    { ...compra, estadoTarjeta: undefined },
    { ...compra, metodoPago: "debito" as const },
    { ...compra, tarjetaId: null },
  ])("hides the action for ineligible/historical movements: %j", movimiento => {
    expect(html([movimiento])).not.toContain('aria-label="Contabilizar');
  });
  it("announces progress and blocks confirmation/edit/delete for every row while saving", () => {
    const markup = html([compra, pago], { confirmandoMovimientoId: "gasto-purchase" });
    expect(markup).toContain("Contabilizando…");
    expect(markup).toMatch(/disabled="" aria-label="Contabilizar Compra" aria-busy="true"/);
    for (const label of ["Editar Compra", "Eliminar Compra", "Editar Pago", "Eliminar Pago", "Contabilizar Pago"]) {
      expect(markup).toContain(`disabled="" aria-label="${label}"`);
    }
  });
  it("blocks confirming while an ordinary edit is saving without claiming issuer progress", () => {
    const markup = html([compra], { actualizandoMovimientoId: "gasto-purchase" });
    expect(markup).not.toContain("Contabilizando…");
    expect(markup).toContain('disabled="" aria-label="Contabilizar Compra" aria-busy="false"');
  });
});
