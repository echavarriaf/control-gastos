"use client";

import { serverTimestamp, type DocumentReference, type DocumentData } from "firebase/firestore";
import { registrarCambioEnTransaccion, transaccionConHistorial } from "@/lib/history/client-writes";
import { esMovimientoTarjetaPendiente } from "./credit-cards/transaction-state";
import { normalizarEstadoBanco, fechaRetiroTarjeta } from "./card-payment-settlement";

/** Read current data: posting must not replay a stale form or settle the bank. */
export async function contabilizarTransaccionTarjeta(referencia: DocumentReference<DocumentData>): Promise<boolean> {
  const coleccion = referencia.parent.id;
  if (coleccion !== "gastos" && coleccion !== "pagosTarjeta") throw new Error("El movimiento no es una transacción de tarjeta.");
  return transaccionConHistorial(referencia, async (transaction, snapshot) => {
    if (!snapshot.exists()) throw new Error("El movimiento ya no existe. Actualiza el historial.");
    const antes = snapshot.data();
    // Repetition and a second client racing the first produce no extra event or timestamp.
    if (antes.estadoTarjeta !== "pendiente") return false;
    if (!esMovimientoTarjetaPendiente({ ...antes, tipo: coleccion === "gastos" ? "gasto" : "pago" })) {
      throw new Error("El movimiento ya no corresponde a una tarjeta pendiente. Actualiza el historial.");
    }
    const cambios: DocumentData = { estadoTarjeta: "contabilizada", actualizadoEn: serverTimestamp() };
    if (coleccion === "pagosTarjeta" && antes.estadoBanco === undefined) {
      // Without this snapshot, legacy bank inference would change when the issuer posts.
      cambios.estadoBanco = normalizarEstadoBanco(antes);
      cambios.fechaLiquidacionBanco = cambios.estadoBanco === "completado" ? fechaRetiroTarjeta(antes) : null;
    }
    const despues = { ...antes, ...cambios };
    transaction.update(referencia, cambios);
    registrarCambioEnTransaccion(transaction, referencia, antes, despues);
    return true;
  });
}
