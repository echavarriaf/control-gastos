import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, type DocumentData, type Firestore } from "firebase/firestore";
import { addDocConHistorial, escribirGrupoConHistorial, setDocConHistorial, updateDocConHistorial } from "@/lib/history/client-writes";

let env: RulesTestEnvironment;
let db: Firestore;
const uid = "audit-final-owner";
const source = (col = "movimientosCuenta", id = "record", user = uid) => doc(db, "users", user, col, id);
const receipt = (col = "movimientosCuenta", id = "record", user = uid) => doc(db, "users", user, "auditoriaFinanciera", col, "documentos", id);
const event = (id: string, user = uid) => doc(db, "users", user, "historialCambios", id);
const manual = () => ({ concepto: "Banco", monto: 50, fecha: "2026-11-03", direccion: "salida", notas: "", creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() });
const categoria = () => ({ nombre: "Categoría", categoriaPresupuesto: "comida", requiereComentario: false, activa: true, orden: 10,
  esSistema: false, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() });
const cases: Array<{ col: string; id: string; datos: () => DocumentData; cambio: DocumentData }> = [
  { col: "movimientosCuenta", id: "record", datos: manual, cambio: { monto: 60 } },
  { col: "gastos", id: "record", datos: () => ({ concepto: "Comida", monto: 50, categoria: "comida", categoriaTarjetaId: "food", categoriaTarjetaNombre: "Comida", comentario: "",
    fecha: "2026-11-03", metodoPago: "debito", tarjetaId: null, estadoTarjeta: null, creadoEn: serverTimestamp() }), cambio: { monto: 60 } },
  { col: "pagosTarjeta", id: "record", datos: () => ({ concepto: "Pago", tarjeta: "Visa", monto: 50, categoria: "general", fecha: "2026-11-03", tarjetaId: "card",
    estadoTarjeta: "pendiente", estadoBanco: "completado", fechaLiquidacionBanco: "2026-11-03", origenFondos: "cuenta_gastos", referencia: "", notas: "", creadoEn: serverTimestamp() }), cambio: { monto: 60 } },
  { col: "pagosFijos", id: "record", datos: () => ({ compromisoId: "fixed", descripcion: "Fijo", monto: 50, fecha: "2026-11-03", metodo: "transferencia", periodicidad: "mensual",
    quincena: 1, periodo: "2026-11", tarjetaId: null, estadoTarjeta: null, referencia: "", notas: "", creadoEn: serverTimestamp() }), cambio: { monto: 60 } },
  { col: "tarjetasCredito", id: "record", datos: () => ({ nombre: "Visa", ultimosCuatro: "1234", saldoInicial: 100, fechaSaldoInicial: "2026-11-01", diaCorte: 10,
    diaPago: 20, activa: true, estrategiaPago: "saldo_completo", pagoObjetivo: null, limiteCredito: 1000, notas: "", creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() }), cambio: { nombre: "Nueva Visa" } },
  { col: "compromisosFijos", id: "record", datos: () => ({ descripcion: "Fijo", monto: 50, diaVencimiento: 14, quincenaPresupuestaria: 1, prioridad: 2,
    metodoPagoPreferido: "transferencia", tarjetaId: null, activo: true, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() }), cambio: { monto: 60 } },
  { col: "categoriasTarjeta", id: "record", datos: categoria, cambio: { orden: 20 } },
  { col: "metasAhorro", id: "record", datos: () => ({ nombre: "Ahorro", objetivo: 100, apartado: 0, fechaObjetivo: null, notas: "", archivada: false,
    creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp() }), cambio: { apartado: 20 } },
  { col: "configuracion", id: "presupuestoFelo", datos: () => ({ limites: { comida: { mensual: 100, quincenal: 50 }, gas: { mensual: 100, quincenal: 50 } }, actualizadoEn: "2026-11-03T12:00:00Z" }), cambio: { limites: { comida: { mensual: 120, quincenal: 60 }, gas: { mensual: 100, quincenal: 50 } } } },
  { col: "configuracion", id: "ingresoPrincipal", datos: () => ({ descripcion: "Salario", montoEstimado: 1000, fuente: "salario", frecuencia: "cada_2_semanas", fechaAncla: "2026-11-06", intervaloDias: 14,
    activa: true, notas: "", actualizadoEn: "2026-11-03T12:00:00Z" }), cambio: { montoEstimado: 1100 } },
  { col: "ingresos", id: "record", datos: () => ({ configuracionIngresoId: "ingresoPrincipal", cicloPagoId: "record", descripcion: "Salario", monto: 1000,
    fechaProgramada: "2026-11-06", fechaRecibida: null, periodoCalendario: "2026-11", numeroPagoMes: 1, numeroPagoAnual: 20, fuente: "salario", estado: "proyectado", recurrente: true,
    notas: "", creadoEn: "2026-11-03T12:00:00Z", actualizadoEn: "2026-11-03T12:00:00Z" }), cambio: { monto: 1100 } },
];
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-presupuesto", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") } });
});
beforeEach(async () => {
  await env.clearFirestore();
  db = collection(env.authenticatedContext(uid).firestore(), "users").firestore;
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore();
    for (const user of [uid, "other"]) await setDoc(doc(admin, "allowedUsers", user), { activo: true });
    await setDoc(doc(admin, "users", uid, "tarjetasCredito", "card"), { nombre: "Visa" });
    await setDoc(doc(admin, "users", uid, "categoriasTarjeta", "food"), { ...categoria(), nombre: "Comida" });
    await setDoc(doc(admin, "users", uid, "cuentas", "cuenta-gastos"), { saldoInicial: 1000 });
  });
});
afterAll(async () => { await env.cleanup(); });

describe("Definitive mandatory audit contract", () => {
  it.each(cases)("requires fresh atomic audit for create/update/delete of $col/$id", async ({ col, id, datos, cambio }) => {
    const ref = source(col, id);
    await assertFails(setDoc(ref, datos()));
    await assertSucceeds(setDocConHistorial(ref, datos()));
    const before = (await getDoc(ref)).data()!;
    await assertFails(updateDoc(ref, cambio));
    await assertSucceeds(updateDocConHistorial(ref, { ...cambio, actualizadoEn: ["ingresos", "configuracion"].includes(col) ? "2026-11-04T12:00:00Z" : serverTimestamp() }));
    expect((await getDoc(ref)).data()).toMatchObject(cambio);
    if (before.creadoEn) expect((await getDoc(ref)).data()!.creadoEn).toEqual(before.creadoEn);
    await assertFails(deleteDoc(ref));
    const events = await getDocs(collection(db, "users", uid, "historialCambios"));
    expect(events.size).toBe(2);
    const link = (await getDoc(receipt(col, id))).data()!;
    expect(events.docs.find(e => e.id === link.eventoId)?.data().despues).toEqual((await getDoc(ref)).data());
  });
  it("rolls back data and pointer on forged audit images, source IDs or owners", async () => {
    await setDocConHistorial(source(), manual());
    const before = (await getDoc(source())).data()!;
    const link = (await getDoc(receipt())).data()!;
    for (const error of ["before", "after", "owner", "id", "collection", "version", "time"]) {
      const batch = writeBatch(db); const id = `forged-${error}`;
      const after = { ...before, monto: 75 };
      batch.update(source(), { monto: 75 });
      batch.set(receipt(), { version: 1, eventoId: id });
      batch.set(event(id), { version: error === "version" ? 2 : 1, actorUid: error === "owner" ? "other" : uid,
        coleccion: error === "collection" ? "pagosTarjeta" : "movimientosCuenta", documentoId: error === "id" ? "other" : "record", accion: "editado",
        antes: error === "before" ? { ...before, monto: 999 } : before, despues: error === "after" ? { ...after, monto: 999 } : after,
        fecha: error === "time" ? Timestamp.fromMillis(1) : serverTimestamp() });
      await assertFails(batch.commit());
      expect((await getDoc(source())).data()).toEqual(before);
      expect((await getDoc(receipt())).data()).toEqual(link);
      expect((await getDoc(event(id))).exists()).toBe(false);
    }
  });
  it("rejects stale pointers, replayed events, standalone events and duplicate events", async () => {
    await setDocConHistorial(source(), manual());
    const before = (await getDoc(source())).data()!;
    const link = (await getDoc(receipt())).data()!;
    await assertFails(updateDoc(source(), { monto: 60 }));
    const batch = writeBatch(db); batch.update(source(), { monto: 60 }); batch.set(receipt(), link);
    await assertFails(batch.commit());
    const previous = (await getDoc(event(link.eventoId))).data()!;
    await assertFails(setDoc(event("replay"), { ...previous, fecha: serverTimestamp() }));
    await assertFails(updateDoc(event(link.eventoId), { accion: "eliminado" }));
    await assertFails(deleteDoc(event(link.eventoId)));
    const duplicate = writeBatch(db); const after = { ...before, monto: 60 };
    duplicate.update(source(), { monto: 60 }); duplicate.set(receipt(), { version: 1, eventoId: "one" });
    for (const id of ["one", "two"]) duplicate.set(event(id), { version: 1, actorUid: uid, coleccion: "movimientosCuenta", documentoId: "record", accion: "editado", antes: before, despues: after, fecha: serverTimestamp() });
    await assertFails(duplicate.commit());
  });
  it("preserves creation even when a forged audited update changes it", async () => {
    await setDocConHistorial(source(), manual()); const before = (await getDoc(source())).data()!;
    const batch = writeBatch(db); const after = { ...before, creadoEn: Timestamp.fromMillis(1) };
    batch.set(source(), after); batch.set(receipt(), { version: 1, eventoId: "creation" });
    batch.set(event("creation"), { version: 1, actorUid: uid, coleccion: "movimientosCuenta", documentoId: "record", accion: "editado", antes: before, despues: after, fecha: serverTimestamp() });
    await assertFails(batch.commit());
    expect((await getDoc(source())).data()).toEqual(before);
  });
  it("allows a legacy document to adopt the contract on first edit without inventing its past", async () => {
    const original = { ...manual(), creadoEn: Timestamp.fromMillis(1), actualizadoEn: Timestamp.fromMillis(2) };
    await env.withSecurityRulesDisabled(async context => { await setDoc(doc(context.firestore(), "users", uid, "movimientosCuenta", "record"), original); });
    await updateDocConHistorial(source(), { monto: 75 });
    const events = await getDocs(collection(db, "users", uid, "historialCambios")); expect(events.size).toBe(1);
    expect(events.docs[0].data()).toMatchObject({ accion: "editado", antes: original, despues: { monto: 75, creadoEn: original.creadoEn } });
  });
  it("keeps exact before/after chains under concurrent operations", async () => {
    await setDocConHistorial(source(), manual());
    await Promise.all([updateDocConHistorial(source(), { monto: 60 }), updateDocConHistorial(source(), { monto: 70 })]);
    const events = (await getDocs(collection(db, "users", uid, "historialCambios"))).docs.map(e => e.data()).sort((a,b) => a.fecha.toMillis()-b.fecha.toMillis());
    expect(events).toHaveLength(3); expect(events[2].antes).toEqual(events[1].despues);
    expect(events[2].despues).toEqual((await getDoc(source())).data());
  });
  it("handles three audited records within rule access limits and refuses unbounded groups", async () => {
    const operations = ["a", "b", "c"].map(id => ({ referencia: source("categoriasTarjeta", id), datos: categoria(), crearSoloSiFalta: true }));
    await assertSucceeds(escribirGrupoConHistorial(operations));
    expect((await getDocs(collection(db, "users", uid, "historialCambios"))).size).toBe(3);
    await expect(escribirGrupoConHistorial([...operations, { ...operations[0], referencia: source("categoriasTarjeta", "d") }])).rejects.toThrow("tres");
    expect((await getDoc(source("categoriasTarjeta", "d"))).exists()).toBe(false);
  });
  it.each([
    ["pendiente", "pendiente"], ["pendiente", "completado"],
    ["contabilizada", "pendiente"], ["contabilizada", "completado"],
  ])("preserves independent states under final rules: %s / %s", async (estadoTarjeta, estadoBanco) => {
    const fechaBanco = estadoBanco === "completado" ? "2026-11-03" : null;
    const ref = await addDocConHistorial(collection(db, "users", uid, "pagosTarjeta"), {
      ...cases[2].datos(), estadoTarjeta, estadoBanco, fechaLiquidacionBanco: fechaBanco,
    });
    const original = (await getDoc(ref)).data()!;
    const nuevoEstado = estadoTarjeta === "pendiente" ? "contabilizada" : "pendiente";
    await updateDocConHistorial(ref, { estadoTarjeta: nuevoEstado, actualizadoEn: serverTimestamp() });
    expect((await getDoc(ref)).data()).toMatchObject({ estadoTarjeta: nuevoEstado, estadoBanco, fechaLiquidacionBanco: fechaBanco, creadoEn: original.creadoEn });
    const nuevoBanco = estadoBanco === "pendiente" ? "completado" : "pendiente";
    const nuevaFecha = nuevoBanco === "completado" ? "2026-11-04" : null;
    await updateDocConHistorial(ref, { estadoBanco: nuevoBanco, fechaLiquidacionBanco: nuevaFecha, actualizadoEn: serverTimestamp() });
    expect((await getDoc(ref)).data()).toMatchObject({ estadoTarjeta: nuevoEstado, estadoBanco: nuevoBanco, fechaLiquidacionBanco: nuevaFecha, creadoEn: original.creadoEn });
  });
  it("rejects unauthorized users and financial account writes regardless of audit", async () => {
    const other = collection(env.authenticatedContext("other").firestore(), "users").firestore;
    await assertFails(setDocConHistorial(doc(other, "users", uid, "movimientosCuenta", "record"), manual()));
    await assertFails(setDocConHistorial(source("cuentas", "cuenta-gastos"), { saldoInicial: 2000 }));
  });
});

it("fits two card purchases with different card/category lookups within the rule budget", async () => {
  await env.withSecurityRulesDisabled(async context => {
    for (const id of ["one", "two"]) {
      await setDoc(doc(context.firestore(), "users", uid, "tarjetasCredito", id), cases[4].datos());
      await setDoc(doc(context.firestore(), "users", uid, "categoriasTarjeta", id), categoria());
    }
  });
  const operations = ["one", "two"].map(id => ({ referencia: source("gastos", id), crearSoloSiFalta: true,
    datos: { ...cases[1].datos(), tarjetaId: id, metodoPago: "tarjeta_credito", estadoTarjeta: "contabilizada", categoriaTarjetaId: id, categoriaTarjetaNombre: "Categoría" } }));
  await assertSucceeds(escribirGrupoConHistorial(operations));
  expect((await getDocs(collection(db, "users", uid, "gastos"))).size).toBe(2);
  expect((await getDocs(collection(db, "users", uid, "historialCambios"))).size).toBe(2);
  await expect(escribirGrupoConHistorial([...operations, { ...operations[0], referencia: source("gastos", "third") }])).rejects.toThrow("dos");
  expect((await getDoc(source("gastos", "third"))).exists()).toBe(false);
});
