import type { EstadoTransaccionTarjeta } from "../types";

/** Legacy transactions without a state remain posted; only explicit pending is excluded. */
export function esTransaccionTarjetaContabilizada(
  transaccion: { estadoTarjeta?: EstadoTransaccionTarjeta | null },
): boolean {
  return transaccion.estadoTarjeta !== "pendiente";
}

/** Only explicit issuer-pending card movements offer one-click posting. */
export function esMovimientoTarjetaPendiente(movimiento: {
  tipo: "gasto" | "pago";
  estadoTarjeta?: unknown;
  tarjetaId?: unknown;
  metodoPago?: unknown;
}): boolean {
  return movimiento.estadoTarjeta === "pendiente"
    && typeof movimiento.tarjetaId === "string" && movimiento.tarjetaId.trim().length > 0
    && (movimiento.tipo === "pago" || movimiento.metodoPago === "tarjeta_credito");
}
