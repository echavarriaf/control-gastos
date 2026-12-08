import type { EstadoTransaccionTarjeta } from "../types";

/** Legacy transactions without a state remain posted; only explicit pending is excluded. */
export function esTransaccionTarjetaContabilizada(
  transaccion: { estadoTarjeta?: EstadoTransaccionTarjeta | null },
): boolean {
  return transaccion.estadoTarjeta !== "pendiente";
}
