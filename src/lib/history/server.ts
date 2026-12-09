import "server-only";
import { FieldValue, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { mismosDatosHistorial, type AccionHistorial, type ColeccionHistorial } from "./types";

/** Application-owned Admin mutations cannot be separated from their audit event. */
export function escribirCambioFinancieroServidor(transaction: Transaction, db: Firestore, uid: string, coleccion: ColeccionHistorial,
  documentoId: string, antes: DocumentData | null, despues: DocumentData | null, accion: AccionHistorial) {
  if (antes?.creadoEn != null && despues && !mismosDatosHistorial(antes.creadoEn, despues.creadoEn)) {
    throw new Error("No se puede cambiar la fecha original de creación.");
  }
  const referencia = db.doc(`users/${uid}/${coleccion}/${documentoId}`);
  const evento = db.collection(`users/${uid}/historialCambios`).doc();
  if (despues === null) transaction.delete(referencia);
  else if (antes === null) transaction.create(referencia, despues);
  else transaction.set(referencia, despues);
  transaction.create(evento, {
    version: 1, actorUid: uid, coleccion, documentoId, antes, despues, accion, fecha: FieldValue.serverTimestamp(),
  });
  transaction.set(db.doc(`users/${uid}/auditoriaFinanciera/${coleccion}/documentos/${documentoId}`), {
    version: 1, eventoId: evento.id,
  });
}
