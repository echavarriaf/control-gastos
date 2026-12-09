import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { mismosDatosHistorial } from "@/lib/history/types";
import { escribirCambioFinancieroServidor } from "@/lib/history/server";
import { idCuotas, validarPlanCuotas, validarReferenciasPlanes, normalizarPlanCuotas as leerPlan, verificarDistribucionPlan } from "./domain";
import type { PlanCuotas } from "./types";
import type { GastoVariable, PagoFijo, PagoTarjeta, TarjetaCredito } from "../types";
import { crearResumenTarjeta } from "../credit-cards/summary";
import { aplicarPlanesCuotas } from "./summary";

export class ErrorPlan extends Error { constructor(message: string, public status = 400) { super(message); } }
export async function listarPlanes(db: Firestore, uid: string) {
  return db.runTransaction(async tx => {
    if ((await tx.get(db.doc(`allowedUsers/${uid}`))).data()?.activo !== true) throw new ErrorPlan("Usuario no autorizado.", 403);
    const docs = await tx.get(db.collection(`users/${uid}/planesCuotas`));
    return docs.docs.map(d => leerPlan(d.id, d.data()));
  });
}
export async function guardarPlan(db: Firestore, uid: string, id: unknown, revision: unknown, input: unknown) {
  if (!idCuotas(id) || !Number.isSafeInteger(revision) || Number(revision) < 0) throw new ErrorPlan("Identificador o revisión inválidos.");
  let datos;
  try { datos = validarPlanCuotas(input); } catch (e) { throw new ErrorPlan(e instanceof Error ? e.message : "Plan inválido."); }
  const plan: PlanCuotas = { id, ...datos };
  const root = db.doc(`users/${uid}`);
  return db.runTransaction(async tx => {
    const [permiso, source, card, control] = await tx.getAll(db.doc(`allowedUsers/${uid}`), root.collection("planesCuotas").doc(id), root.collection("tarjetasCredito").doc(plan.tarjetaId), root.collection("planesCuotasControl").doc(plan.tarjetaId));
    if (permiso.data()?.activo !== true) throw new ErrorPlan("Usuario no autorizado.", 403);
    if (!card.exists) throw new ErrorPlan("La tarjeta no está disponible.");
    const antes = source.data() ?? null;
    if ((antes?.revision ?? 0) !== revision) throw new ErrorPlan("El plan cambió en otra sesión. Actualiza antes de corregirlo.", 409);
    if (antes && antes.tarjetaId !== plan.tarjetaId) throw new ErrorPlan("No se puede cambiar la tarjeta de un plan existente.");
    const [todos, compras, pagos, fijos] = await Promise.all([tx.get(root.collection("planesCuotas")), tx.get(root.collection("gastos")), tx.get(root.collection("pagosTarjeta")), tx.get(root.collection("pagosFijos"))]);
    const planes = [...todos.docs.filter(d => d.id !== id).map(d => leerPlan(d.id, d.data())), plan];
    const gastos = compras.docs.map(d => ({ ...d.data(), id: d.id }) as GastoVariable);
    const payments = pagos.docs.map(d => ({ ...d.data(), id: d.id }) as PagoTarjeta);
    try {
      validarReferenciasPlanes(planes, gastos, payments);
      // New allocations require issuer posting; existing ones survive state reversal
      // and cease amortizing until reposted, independently of bank settlement.
      const anteriores = antes ? leerPlan(id, antes).asignaciones : [];
      for (const a of datos.asignaciones) if (!anteriores.some(b => mismosDatosHistorial(a, b)) && !payments.some(p => p.id === a.pagoId && p.estadoTarjeta !== "pendiente")) throw new Error("El pago nuevo debe estar contabilizado por el emisor.");
      const verificacionesAnteriores = antes ? leerPlan(id, antes).pagosVerificados : [];
      for (const v of datos.pagosVerificados) if (!verificacionesAnteriores.some(a => mismosDatosHistorial(a, v)) && !payments.some(p => p.id === v.pagoId && p.estadoTarjeta !== "pendiente")) throw new Error("La distribución nueva debe proceder de un pago contabilizado.");
      verificarDistribucionPlan(plan, payments, gastos);
      const tarjeta = { ...card.data(), id: card.id } as TarjetaCredito;
      const resumen = aplicarPlanesCuotas(crearResumenTarjeta(tarjeta, gastos, fijos.docs.map(d => ({ ...d.data(), id: d.id }) as PagoFijo), payments, new Date()), planes, gastos, payments, new Date());
      const anterior = antes ? leerPlan(id, antes) : null;
      // Existing plans may be reconciled one at a time after a shared payment.
      // Availability remains unverified until every affected plan agrees.
      const sinAsignaciones = (p: typeof datos) => { const { asignaciones: _a, pagosVerificados: _v, descripcion: _d, confirmadoEmisor: _c, ...resto } = p; void _a; void _v; void _d; void _c; return resto; };
      const soloConciliacion = anterior && mismosDatosHistorial(sinAsignaciones(datos), sinAsignaciones(validarPlanCuotas(Object.fromEntries(Object.entries(anterior).filter(([k]) => !["id", "revision"].includes(k))))));
      if (resumen.financiacion?.error && datos.estado === "activo" && !soloConciliacion) throw new Error(resumen.financiacion.error);
    } catch (e) { throw new ErrorPlan(e instanceof Error ? e.message : "Concilia el plan.", 409); }
    const despues = { ...datos, revision: Number(revision) + 1, creadoEn: antes?.creadoEn ?? FieldValue.serverTimestamp(), actualizadoEn: FieldValue.serverTimestamp() };
    escribirCambioFinancieroServidor(tx, db, uid, "planesCuotas", id, antes, despues, antes ? "editado" : "creado");
    tx.set(root.collection("planesCuotasControl").doc(plan.tarjetaId), { revision: Number(control.data()?.revision ?? 0) + 1 });
    return { ...plan, revision: despues.revision };
  });
}
