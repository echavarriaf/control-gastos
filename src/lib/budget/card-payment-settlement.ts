import type { EstadoLiquidacionBanco } from "./types";
import { pagoTarjetaSaleDeCuenta } from "./payment-origin";

interface EstadoPago {
  estadoBanco?: unknown;
  estadoTarjeta?: unknown;
  fechaLiquidacionBanco?: unknown;
  fecha?: unknown;
  origenFondos?: unknown;
}

/** Legacy documents used the issuer state for both sides of the payment. */
export function normalizarEstadoBanco(pago: EstadoPago): EstadoLiquidacionBanco {
  if (pago.estadoBanco === "pendiente" || pago.estadoBanco === "completado") return pago.estadoBanco;
  return pago.estadoTarjeta === "pendiente" ? "pendiente" : "completado";
}

export function retiroTarjetaCompletado(pago: EstadoPago): boolean {
  return pagoTarjetaSaleDeCuenta(pago) && normalizarEstadoBanco(pago) === "completado";
}

export function retiroTarjetaPendiente(pago: EstadoPago): boolean {
  return pagoTarjetaSaleDeCuenta(pago) && normalizarEstadoBanco(pago) === "pendiente";
}

export function fechaRetiroTarjeta(pago: EstadoPago): string {
  const fecha = typeof pago.fechaLiquidacionBanco === "string" ? pago.fechaLiquidacionBanco : pago.fecha;
  return typeof fecha === "string" ? fecha.slice(0, 10) : "";
}
