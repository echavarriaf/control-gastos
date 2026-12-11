import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocFromServer, getDocsFromServer, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { setDocConHistorial, updateDocConHistorial } from "@/lib/history/client-writes";

const projectId = "demo-presupuesto";
const uid = "uat-legacy-owner";
const movement = () => ({
  concepto: "Gasto UAT legacy", monto: 25, categoria: "comida",
  categoriaTarjetaId: "food", categoriaTarjetaNombre: "Comida", comentario: "",
  fecha: "2026-11-03", metodoPago: "debito", tarjetaId: null, estadoTarjeta: null,
  creadoEn: serverTimestamp(),
});

describe.sequential("UAT-14/UAT-15 compatibilidad y auditoría en Firebase emulado", () => {
  it.each([
    { file: "firestore.transition.rules", transition: true },
    { file: "firestore.rules", transition: false },
  ])("prueba cliente anterior, v1 y suspensión con $file", async ({ file, transition }) => {
    const env = await initializeTestEnvironment({
      projectId, firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync(file, "utf8") },
    });
    const path = ["users", uid, "gastos", "legacy"] as const;
    const allow = async (active: boolean) => env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), "allowedUsers", uid), { activo: active, rol: "usuario" });
    });
    try {
      await env.clearFirestore();
      await allow(true);
      await env.withSecurityRulesDisabled(async context => {
        await setDoc(doc(context.firestore(), "users", uid, "categoriasTarjeta", "food"), {
          nombre: "Comida", categoriaPresupuesto: "comida", activa: true, requiereComentario: false,
        });
      });
      const db = env.authenticatedContext(uid).firestore();
      const old = doc(db, ...path);
      const log = collection(db, "users", uid, "historialCambios");
      if (transition) {
        await assertSucceeds(setDoc(old, movement()));
      } else {
        await assertFails(setDoc(old, movement()));
        expect((await getDocFromServer(old)).exists()).toBe(false);
        await env.withSecurityRulesDisabled(async context => { await setDoc(doc(context.firestore(), ...path), movement()); });
        await assertFails(updateDoc(old, { monto: 27 }));
      }
      const before = (await getDocFromServer(old)).data();
      expect(before?.monto).toBe(25);
      expect((await getDocsFromServer(log)).empty).toBe(true);

      await assertSucceeds(updateDocConHistorial(old, { monto: 30, actualizadoEn: serverTimestamp() }));
      const source = (await getDocFromServer(old)).data();
      const pointer = (await getDocFromServer(doc(db, "users", uid, "auditoriaFinanciera", "gastos", "documentos", old.id))).data();
      expect(pointer?.version).toBe(1);
      const history = await getDocsFromServer(log);
      expect(history.size).toBe(1);
      const event = history.docs[0];
      expect(event.id).toBe(pointer?.eventoId);
      expect(event.data()).toMatchObject({ version: 1, actorUid: uid, accion: "editado", antes: before, despues: source });
      expect(source?.monto).toBe(30);
      expect(source?.creadoEn).toEqual(before?.creadoEn);
      await assertFails(updateDoc(event.ref, { accion: "creado" }));
      await assertSucceeds(setDocConHistorial(doc(db, "users", uid, "gastos", "v1"), movement()));
      await assertFails(getDocFromServer(doc(env.authenticatedContext("otro-uat").firestore(), ...path)));

      await allow(false);
      await assertFails(getDocFromServer(old));
      await assertFails(updateDoc(old, { monto: 35 }));
      await allow(true);
      expect((await getDocFromServer(old)).data()).toEqual(source);
    } finally { await env.cleanup(); }
  });
});
