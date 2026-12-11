import { mkdtempSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";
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
  const legacyDirectory = process.env.UAT_LEGACY_DIR;
  it.skipIf(!legacyDirectory)("adopta una escritura del cliente legacy auténtico sin duplicar fuente ni auditoría", async () => {
    const compiled = join(mkdtempSync(resolve(".uat-local", "legacy-protocol-")), "client-writes.mjs");
    await build({
      entryPoints: [resolve(legacyDirectory ?? "", "src/lib/history/client-writes.ts")],
      outfile: compiled, bundle: true, packages: "external", platform: "node", format: "esm",
    });
    const legacy = await import(compiled) as typeof import("@/lib/history/client-writes");
    const env = await initializeTestEnvironment({
      projectId, firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.transition.rules", "utf8") },
    });
    const fixtureUid = "uat-original-client";
    try {
      await env.clearFirestore();
      await env.withSecurityRulesDisabled(async context => {
        const db = context.firestore();
        await setDoc(doc(db, "allowedUsers", fixtureUid), { activo: true, rol: "usuario" });
        await setDoc(doc(db, "users", fixtureUid, "categoriasTarjeta", "food"), {
          nombre: "Comida", categoriaPresupuesto: "comida", activa: true, requiereComentario: false,
        });
      });
      const db = env.authenticatedContext(fixtureUid).firestore();
      const user = doc(db, "users", fixtureUid);
      const gastos = collection(user, "gastos");
      const log = collection(user, "historialCambios");

      const original = await legacy.addDocConHistorial(gastos, movement());
      const initial = (await getDocFromServer(original)).data();
      const [oldEvent] = (await getDocsFromServer(log)).docs;
      const pointer = doc(user, "auditoriaFinanciera", "gastos", "documentos", original.id);
      expect(oldEvent.data()).toMatchObject({ accion: "creado", documentoId: original.id, despues: initial });
      expect(oldEvent.data().version).toBeUndefined();
      expect((await getDocFromServer(pointer)).exists()).toBe(false);

      const edit = { monto: 30, actualizadoEn: serverTimestamp() };
      await updateDocConHistorial(original, edit);
      await updateDocConHistorial(original, edit);
      const saved = (await getDocFromServer(original)).data();
      const link = (await getDocFromServer(pointer)).data();
      const audit = (await getDocsFromServer(log)).docs;
      expect((await getDocsFromServer(gastos)).docs.map(record => record.id)).toEqual([original.id]);
      expect(saved?.monto).toBe(30);
      expect(saved?.creadoEn).toEqual(initial?.creadoEn);
      expect(audit).toHaveLength(2);
      expect(audit.find(record => record.id === oldEvent.id)?.data()).toEqual(oldEvent.data());
      expect(link?.version).toBe(1);
      expect(audit.find(record => record.id === link?.eventoId)?.data()).toMatchObject({
        version: 1, accion: "editado", documentoId: original.id, antes: initial, despues: saved,
      });

      const definitive = await initializeTestEnvironment({
        projectId, firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") },
      });
      try {
        const definitiveDb = definitive.authenticatedContext(fixtureUid).firestore();
        const sameExpense = doc(definitiveDb, "users", fixtureUid, "gastos", original.id);
        await assertFails(legacy.updateDocConHistorial(sameExpense, { monto: 35, actualizadoEn: serverTimestamp() }));
        expect((await getDocFromServer(sameExpense)).data()).toEqual(saved);
        expect((await getDocsFromServer(collection(definitiveDb, "users", fixtureUid, "historialCambios"))).size).toBe(2);
      } finally {
        await definitive.cleanup();
      }
    } finally {
      await env.cleanup();
    }
  });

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
