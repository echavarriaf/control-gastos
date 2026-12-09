import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CreditCardsView } from "./CreditCardsView";
import { crearResumenTarjetas } from "@/lib/budget/credit-cards/aggregate";
import type { GastoVariable, PagoTarjeta, TarjetaCredito } from "@/lib/budget/types";

const tarjeta: TarjetaCredito = { id: "card", nombre: "Visa", ultimosCuatro: "1234", saldoInicial: 100, fechaSaldoInicial: "2026-10-01", diaCorte: 25, diaPago: 20,
  activa: true, estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 1000, notas: "" };
const compra: GastoVariable = { id: "purchase", concepto: "Compra", monto: 75, categoria: null, fecha: "2026-10-05", creadoEn: "2026-10-05T12:00:00Z", tarjetaId: tarjeta.id,
  metodoPago: "tarjeta_credito", estadoTarjeta: "pendiente" };
function summary(gastos = [compra], pagos: PagoTarjeta[] = [], tarjetas = [tarjeta]) {
  return crearResumenTarjetas({ tarjetas, gastos, pagos, pagosFijos: [] }, new Date(2026, 9, 10, 12));
}
type Props = Parameters<typeof CreditCardsView>[0];
function html(values = summary(), overrides: Partial<Props> = {}) {
  return renderToStaticMarkup(<CreditCardsView {...values} cargando={false} onConfigurar={vi.fn()} {...overrides} />);
}
function pendientes(markup: string) {
  const block = markup.match(/<section aria-label="Pendientes y proyección de Visa"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  if (!block) throw new Error("Missing pending/projected card section");
  return block;
}
describe("Pending and projected card presentation", () => {
  it("shows official and projected debt separately, including pending amounts on a collapsed card", () => {
    const result = html();
    expect(result).toContain("Saldo oficial total");
    expect(result).toContain("Deuda contabilizada; excluye pendientes");
    expect(result).toContain("$100.00");
    expect(result).toContain('aria-expanded="false"');
    const card = pendientes(result);
    expect(card).toContain("Compras pendientes"); expect(card).toContain("$75.00");
    expect(card).toContain("Pagos pendientes en tarjeta"); expect(card).toContain("$0.00");
    expect(card).toContain("Deuda proyectada"); expect(card).toContain("$175.00");
    expect(result).toContain("no saldo oficial ni dinero disponible");
    expect(result).toContain("no son reservas bancarias");
  });
  it("updates the same pending purchase after issuer posting without double counting", () => {
    const result = html(summary([{ ...compra, estadoTarjeta: "contabilizada" }]));
    const card = pendientes(result);
    expect(card).toContain("$0.00"); expect(card).not.toContain("$75.00"); expect(card).toContain("$175.00");
  });
  it.each(["pendiente", "completado"] as const)("labels issuer-pending payments independently of bank %s", estadoBanco => {
    const pago: PagoTarjeta = { id: "payment", concepto: "Pago", monto: 40, categoria: "general", fecha: "2026-10-06", creadoEn: "2026-10-06T12:00:00Z",
      tarjetaId: tarjeta.id, estadoTarjeta: "pendiente", estadoBanco, fechaLiquidacionBanco: estadoBanco === "completado" ? "2026-10-06" : null };
    const result = html(summary([compra], [pago]));
    expect(pendientes(result)).toContain("$40.00"); expect(pendientes(result)).toContain("$135.00");
    expect(result).toContain("retiro bancario independiente");
  });
  it("keeps official credit distinct when projected debt is zero", () => {
    const result = html(summary([compra], [], [{ ...tarjeta, saldoInicial: -200 }]));
    expect(result).toContain("Crédito a favor:"); expect(result).toContain("$200.00");
    expect(pendientes(result)).toContain("$0.00"); expect(pendientes(result)).toContain("crédito a favor oficial se muestra aparte");
  });
  it("shows a zero empty summary without fabricating cards", () => {
    const result = html(summary([], [], []));
    expect(result).toContain("Compras pendientes"); expect(result).toContain("Deuda proyectada");
    expect(result).toContain("$0.00"); expect(result).not.toContain("Pendientes y proyección de Visa");
  });
  it.each([{ cargando: true }, { errorDatos: "Error de carga" }])("hides partial figures while data is unavailable: %j", state => {
    const result = html(summary(), state);
    expect(result).not.toContain("$175.00"); expect(result).not.toContain("$100.00");
    expect(result).not.toContain("Deuda proyectada");
    expect(result).toContain(state.cargando ? "Cargando tarjetas" : "No se pueden mostrar los importes");
  });
});
