"use client";
import { AUDIT_CONTRACT_VERSION, AUDIT_WRITE_REJECTED_EVENT } from "./contract-version";
import { collection, doc, getDocFromServer, runTransaction, serverTimestamp, type CollectionReference, type DocumentData, type DocumentReference, type DocumentSnapshot, type Transaction } from "firebase/firestore";
import { esColeccionHistorial, mezclarDatos, mismosDatosHistorial, tieneCambioFinanciero, type EventoHistorial } from "./types";

export async function transaccionConHistorial<T>(referencia: DocumentReference<DocumentData>, operacion: (transaction: Transaction, snapshot: DocumentSnapshot<DocumentData>) => Promise<T>, adicionales: DocumentReference<DocumentData>[] = []): Promise<T> {
  for (let intento = 0; ; intento++) {
    let leidos: Array<{ referencia: DocumentReference<DocumentData>; datos: DocumentData | null }> | undefined;
    try {
      return await runTransaction(referencia.firestore, async transaction => {
        const referencias = [referencia, ...adicionales];
        const snapshots = await Promise.all(referencias.map(ref => transaction.get(ref)));
        leidos = snapshots.map((snapshot, index) => ({ referencia: referencias[index], datos: snapshot.exists() ? snapshot.data() : null }));
        return operacion(transaction, snapshots[0]);
      });
    } catch (error) {
      // Before-image security checks can reject a stale client transaction before
      // Firestore reports its optimistic conflict. Retry only a verified change,
      // never an unchanged permission failure or a rejected financial operation.
      if (intento >= 2 || !error || typeof error !== "object" || !("code" in error) || error.code !== "permission-denied" || leidos === undefined) {
        notificarRechazo(error); throw error;
      }
      let actuales: Array<DocumentData | null>;
      try {
        actuales = await Promise.all(leidos.map(async leido => {
          const snapshot = await getDocFromServer(leido.referencia);
          return snapshot.exists() ? snapshot.data() : null;
        }));
      } catch {
        notificarRechazo(error); throw error;
      }
      if (leidos.every((leido, index) => mismosDatosHistorial(leido.datos, actuales[index]))) {
        notificarRechazo(error); throw error;
      }
    }
  }
}

export function registrarCambioEnTransaccion(transaction: Transaction, referencia: DocumentReference<DocumentData>, antes: DocumentData | null, despues: DocumentData) {
  const partes = referencia.path.split("/");
  if (partes.length !== 4 || partes[0] !== "users" || !esColeccionHistorial(partes[2]) || !referencia.parent.parent) throw new Error("Referencia financiera no válida para el historial.");
  if (antes?.creadoEn != null && !mismosDatosHistorial(antes.creadoEn, despues.creadoEn)) {
    throw new Error("No se puede cambiar la fecha original de creación.");
  }
  const evento: EventoHistorial = { version: AUDIT_CONTRACT_VERSION, actorUid: partes[1], coleccion: partes[2], documentoId: partes[3], accion: antes ? "editado" : "creado",
    antes, despues, fecha: serverTimestamp() };
  // The owner root comes from the validated financial reference, never from user input.
  const historial = doc(collection(referencia.parent.parent, "historialCambios"));
  transaction.set(historial, evento);
  transaction.set(doc(referencia.parent.parent, "auditoriaFinanciera", partes[2], "documentos", partes[3]), {
    version: AUDIT_CONTRACT_VERSION, eventoId: historial.id,
  });
}
export async function addDocConHistorial(referencia: CollectionReference<DocumentData>, datos: DocumentData) {
  const documento = doc(referencia);
  await transaccionConHistorial(documento, async (transaction, snapshot) => {
    if (snapshot.exists()) throw new Error("Ya existe el registro.");
    transaction.set(documento, datos);
    registrarCambioEnTransaccion(transaction, documento, null, datos);
  });
  return documento;
}
export async function setDocConHistorial(referencia: DocumentReference<DocumentData>, datos: DocumentData, opciones?: { merge: boolean }) {
  await transaccionConHistorial(referencia, async (transaction, snapshot) => {
    const antes = snapshot.exists() ? snapshot.data() : null;
    const despues = opciones?.merge ? mezclarDatos(antes ?? {}, datos) : { ...datos };
    if (antes?.creadoEn != null) despues.creadoEn = antes.creadoEn;
    if (antes && !tieneCambioFinanciero(antes, despues)) return;
    transaction.set(referencia, despues);
    registrarCambioEnTransaccion(transaction, referencia, antes, despues);
  });
}
export async function updateDocConHistorial(referencia: DocumentReference<DocumentData>, datos: DocumentData) {
  await transaccionConHistorial(referencia, async (transaction, snapshot) => {
    if (!snapshot.exists()) throw new Error("El registro ya no existe. Actualiza la pantalla.");
    if (Object.keys(datos).some(campo => campo.includes("."))) throw new Error("El historial requiere campos completos.");
    const antes = snapshot.data(); const despues = { ...antes, ...datos };
    if (antes.creadoEn != null) despues.creadoEn = antes.creadoEn;
    if (antes && !tieneCambioFinanciero(antes, despues)) return;
    transaction.set(referencia, despues);
    registrarCambioEnTransaccion(transaction, referencia, antes, despues);
  });
}

/** Small multi-document operations read all sources before queuing writes. */
export async function escribirGrupoConHistorial(operaciones: ReadonlyArray<{
  referencia: DocumentReference<DocumentData>; datos: DocumentData; crearSoloSiFalta?: boolean;
}>) {
  if (operaciones.length === 0) return;
  if (operaciones.length > 3) throw new Error("La auditoría admite hasta tres registros financieros por transacción.");
  if (operaciones.length > 2 && operaciones.some(op => op.referencia.parent.id !== "categoriasTarjeta")) {
    throw new Error("Agrupa como máximo dos registros financieros con referencias externas.");
  }
  const ids = operaciones.map(op => op.referencia.path);
  if (new Set(ids).size !== ids.length || operaciones.some(op => op.referencia.firestore !== operaciones[0].referencia.firestore)) {
    throw new Error("Grupo financiero no válido.");
  }
  await transaccionConHistorial(operaciones[0].referencia, async transaction => {
    const snapshots = await Promise.all(operaciones.map(op => transaction.get(op.referencia)));
    operaciones.forEach((op, index) => {
      const snapshot = snapshots[index];
      if (op.crearSoloSiFalta && snapshot.exists()) return;
      if (!op.crearSoloSiFalta && !snapshot.exists()) throw new Error("El registro ya no existe. Actualiza la pantalla.");
      const antes = snapshot.exists() ? snapshot.data() : null;
      const despues = { ...antes, ...op.datos };
      if (antes?.creadoEn != null) despues.creadoEn = antes.creadoEn;
      if (antes && !tieneCambioFinanciero(antes, despues)) return;
      transaction.set(op.referencia, despues);
      registrarCambioEnTransaccion(transaction, op.referencia, antes, despues);
    });
  }, operaciones.slice(1).map(op => op.referencia));
}

function notificarRechazo(error: unknown) {
  if (typeof window !== "undefined" && error && typeof error === "object" && "code" in error && error.code === "permission-denied") {
    window.dispatchEvent(new Event(AUDIT_WRITE_REJECTED_EVENT));
  }
}
