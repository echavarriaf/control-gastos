import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { leerPaginas } from "@/lib/export/repository";
import { normalizarLimites } from "@/lib/budget/utils";
import { reconstruirEtapasLimites } from "./carry-over-history";
import { crearHistorialArrastres } from "./carry-over-report";
import type { OpcionesHistorialArrastres } from "./carry-over-types";
export class ErrorReporteArrastres extends Error { constructor(message: string, public status: number) { super(message); } }
export async function cargarHistorialArrastres(db: Firestore, uid: string, opciones: OpcionesHistorialArrastres, ahora = new Date().toISOString()) {
  return db.runTransaction(async tx => {
    if ((await tx.get(db.doc(`allowedUsers/${uid}`))).data()?.activo !== true) throw new ErrorReporteArrastres("Usuario no autorizado.", 403);
    const root = db.doc(`users/${uid}`);
    const [config, pointer] = await tx.getAll(root.collection("configuracion").doc("presupuestoFelo"), root.collection("auditoriaFinanciera").doc("configuracion").collection("documentos").doc("presupuestoFelo"));
    const [gastos, auditoria] = await Promise.all([leerPaginas(root.collection("gastos"), tx), leerPaginas(root.collection("historialCambios").where("coleccion", "==", "configuracion"), tx)]);
    const eventos = auditoria.filter(d => d.get("documentoId") === "presupuestoFelo").map(d => ({ ...d.data(), id: d.id }));
    const actual = config.data() ?? null;
    const eventoId: unknown = pointer.get("eventoId");
    const etapas = reconstruirEtapasLimites(actual, pointer.get("version") === 1 && typeof eventoId === "string" ? eventoId : null, eventos, uid, ahora);
    return crearHistorialArrastres({ ahora, etapas, gastos: gastos.map(d => ({ id: d.id, datos: d.data() })), limitesActuales: normalizarLimites(actual?.limites),
      advertencias: etapas.length ? [] : ["No hay una cadena de límites históricos verificable desde la configuración actual. Los períodos sin respaldo no usan los límites actuales salvo estimación solicitada explícitamente."] }, opciones);
  }, { readOnly: true });
}
