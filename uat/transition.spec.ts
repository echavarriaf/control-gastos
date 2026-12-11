import { readFileSync, lstatSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type TestInfo } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDocFromServer, getDocsFromServer, getFirestore, query, runTransaction, Timestamp, where, type DocumentReference } from "firebase/firestore";
import { escribirGrupoConHistorial, updateDocConHistorial } from "../src/lib/history/client-writes";
import { keyFingerprint, origin, project, stageNotice, stageVersion, tokenUid } from "./identity";
import { localDir } from "./local-state";

const uid = "uat-automation-1866ca171ca98da6f107";
const zone = "America/New_York";
const legacyCommit = "6dab6c7618cd1f7013985e8aafddc2cce11608bc";
const v1Commit = "ceb12ef5fce72957936c1d3136b3c6469543a31a";

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function stageGet(path: string, token?: string) {
  return fetch(origin + path, {
    redirect: "error", signal: AbortSignal.timeout(12_000),
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

async function isolatedStage(info: TestInfo, scenario: (context: {
  run: string; db: ReturnType<typeof getFirestore>; token: string;
}) => Promise<void>, phase?: "legacy" | "v1") {
  const run = process.env.UAT_RUN_ID ?? "";
  const expectedCommit = phase === "legacy" ? legacyCommit : v1Commit;
  const authorized = phase
    ? process.env.UAT_MODE === "client-rollout" && process.env.UAT_VERCEL_VERIFIED_SHA === expectedCommit
    : process.env.UAT_MODE === "transition" && process.env.UAT_CONFIRM_WRITES === project && process.env.UAT_WRITE_UID === uid;
  check(authorized && /^uat-[a-z0-9-]{5,33}$/.test(run)
    && !process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_AUTH_EMULATOR_HOST,
  "Se requiere confirmar explícitamente el proyecto, UID y ejecución de staging.");
  const file = resolve(localDir, "automation-credentials.json");
  const stat = lstatSync(file);
  check(stat.isFile() && (stat.mode & 0o077) === 0, "Archivo de credenciales sin protección 0600.");
  const local = JSON.parse(readFileSync(file, "utf8"));
  check(local.uid === uid && local.firebase?.projectId === project
    && [`${project}.firebaseapp.com`, new URL(origin).host].includes(local.firebase.authDomain)
    && keyFingerprint(local.firebase.apiKey) === process.env.UAT_FIREBASE_WEB_API_KEY_SHA256, "Identidad local ajena a staging.");
  const [home, version] = await Promise.all([stageGet("/"), stageGet("/api/version")]);
  const payload = version.ok ? await version.json() : null;
  const v = phase === "legacy"
    ? payload?.environment === "staging" && payload.auditContract === 0
      && payload.firebaseProject === project && payload.commit === expectedCommit && { commit: expectedCommit }
    : stageVersion(payload);
  check(home.ok && (await home.text()).includes(stageNotice) && v, "Marcador o contrato de auditoría de staging inválido.");
  if (phase && v.commit) check(v.commit === expectedCommit, "El cliente activo no coincide con el SHA esperado.");
  info.annotations.push({ type: "version", description: v.commit ?? (phase ? `${expectedCommit} corroborado en Vercel` : "Auditoría v1, SHA omitido por /api/version") });
  const app = initializeApp({ projectId: project, apiKey: local.firebase.apiKey }, run);
  try {
    const { user } = await signInWithEmailAndPassword(getAuth(app), local.email, local.password);
    const result = await user.getIdTokenResult();
    check(user.uid === uid && tokenUid(result.token) === uid && result.signInProvider === "password", "El token no pertenece al UID dedicado de staging.");
    const db = getFirestore(app);
    const access = (await getDocFromServer(doc(db, "allowedUsers", uid))).data();
    check(access?.rol === "usuario" && access.activo === true, "El UID debe estar activo y tener rol usuario.");
    await scenario({ run, db, token: result.token });
  } finally {
    await deleteApp(app);
  }
}

async function requireNew(reference: DocumentReference) {
  check(!(await getDocFromServer(reference)).exists(), "Ya existe la fixture o el límite. Se conservó sin cambios.");
}

test("UAT-13 límite auditado y arrastre del período abierto en staging", async ({}, info) => {
  info.annotations.push({ type: "expected", description: "El límite auditado y un gasto propio producen un déficit provisional verificable." });
  await isolatedStage(info, async ({ run, db, token }) => {
    const dateParts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const day = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
    const read = async () => {
      const params = new URLSearchParams({ desde: day, hasta: day, categoria: "comida", zonaHoraria: zone });
      const response = await stageGet(`/api/reports/carry-over?${params}`, token);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.hoy).toBe(day);
      expect(body.periodos).toHaveLength(1);
      expect(body.periodos[0].abierto).toBe(true);
      return body.periodos[0].detalles[0];
    };
    const before = await read();
    const root = doc(db, "users", uid);
    const config = doc(root, "configuracion", "presupuestoFelo");
    const expense = doc(root, "gastos", `${run}-arrastre`);
    await Promise.all([requireNew(config), requireNew(expense)]);
    const category = (await getDocFromServer(doc(root, "categoriasTarjeta", "supermercado"))).data();
    check(category?.activa && category.categoriaPresupuesto === "comida", "Falta la categoría de comida del UID dedicado.");
    await escribirGrupoConHistorial([
      { referencia: config, crearSoloSiFalta: true, datos: { limites: { comida: { mensual: 200, quincenal: 100 }, gas: { mensual: 120, quincenal: 60 } }, actualizadoEn: new Date().toISOString() } },
      { referencia: expense, crearSoloSiFalta: true, datos: { concepto: `${run} gasto para arrastre`, monto: 125, categoria: "comida",
        categoriaTarjetaId: "supermercado", categoriaTarjetaNombre: category.nombre, comentario: "", fecha: day,
        metodoPago: "debito", tarjetaId: null, estadoTarjeta: null, creadoEn: Timestamp.now() } },
    ]);
    const pointer = (await getDocFromServer(doc(root, "auditoriaFinanciera", "configuracion", "documentos", config.id))).data();
    expect(pointer?.version).toBe(1);
    const live = await read();
    const generated = Math.round((100 - before.gasto - 125) * 100) / 100;
    expect(live).toMatchObject({ calidad: "reconstruido", presupuestoBase: 100, gasto: before.gasto + 125, generado: generated, eventoId: pointer?.eventoId });
    expect(live.arrastreSaliente).toBeLessThan(0);
    info.annotations.push({ type: "actual", description: `Período provisional. Gasto ${live.gasto}, generado ${live.generado}, arrastre saliente ${live.arrastreSaliente}. Cierre natural pendiente.` });
  });
});

test("UAT-14 escritura legacy representativa y adopción auditada en staging", async ({}, info) => {
  info.annotations.push({ type: "expected", description: "Las reglas transitorias aceptan una escritura legacy representativa y su adopción v1." });
  await isolatedStage(info, async ({ run, db }) => {
    const root = doc(db, "users", uid);
    const source = doc(root, "gastos", `${run}-legacy`);
    const pointer = doc(root, "auditoriaFinanciera", "gastos", "documentos", source.id);
    const category = (await getDocFromServer(doc(root, "categoriasTarjeta", "gas"))).data();
    check(category?.activa && category.categoriaPresupuesto === "gas", "Falta la categoría de combustible del UID dedicado.");
    const created = Timestamp.now();
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(created.toDate());
    await runTransaction(db, async transaction => {
      check(!(await transaction.get(source)).exists() && !(await transaction.get(pointer)).exists(), "La fixture legacy ya existe.");
      transaction.set(source, { concepto: `${run} escritura legacy`, monto: 25, categoria: "gas", categoriaTarjetaId: "gas",
        categoriaTarjetaNombre: category.nombre, comentario: "", fecha: day, metodoPago: "debito",
        tarjetaId: null, estadoTarjeta: null, creadoEn: created });
    });
    const before = (await getDocFromServer(source)).data();
    expect(before?.monto).toBe(25);
    expect((await getDocFromServer(pointer)).exists()).toBe(false);
    await updateDocConHistorial(source, { monto: 30, actualizadoEn: Timestamp.now() });
    const saved = (await getDocFromServer(source)).data();
    const link = (await getDocFromServer(pointer)).data();
    expect(link?.version).toBe(1);
    check(typeof link?.eventoId === "string", "Falta el enlace de auditoría.");
    const event = (await getDocFromServer(doc(root, "historialCambios", link.eventoId))).data();
    expect(saved?.monto).toBe(30);
    expect(saved?.creadoEn).toEqual(before?.creadoEn);
    expect(event).toMatchObject({ version: 1, actorUid: uid, coleccion: "gastos", documentoId: source.id, accion: "editado", antes: before, despues: saved });
    info.annotations.push({ type: "actual", description: "Escritura legacy representativa aceptada; adopción v1 verificó fuente, evento, enlace y fecha original. Cliente anterior auténtico pendiente." });
  });
});

test("UAT-14 cliente auténtico: verificación independiente tras cada despliegue", async ({}, info) => {
  const phase = process.env.UAT_CLIENT_PHASE;
  check(phase === "legacy" || phase === "v1", "Indica la fase legacy o v1.");
  await isolatedStage(info, async ({ run, db }) => {
    const user = doc(db, "users", uid);
    const label = `${run} transición real UAT-14`;
    const rows = await getDocsFromServer(query(collection(user, "gastos"), where("concepto", "==", label)));
    expect(rows.size).toBe(1);
    const source = rows.docs[0];
    const movement = source.data();
    const creation = movement.creadoEn;
    check(creation instanceof Timestamp, "El movimiento no conserva una creación verificable.");
    const pointer = await getDocFromServer(doc(user, "auditoriaFinanciera", "gastos", "documentos", source.id));
    const events = (await getDocsFromServer(query(collection(user, "historialCambios"), where("documentoId", "==", source.id))))
      .docs.filter(event => event.data().coleccion === "gastos");
    const oldEvents = events.filter(event => event.data().version === undefined);
    expect(oldEvents).toHaveLength(1);
    expect(oldEvents[0].data()).toMatchObject({ actorUid: uid, accion: "creado", antes: null, despues: { monto: 25 } });
    const key = { sourceId: source.id, event: oldEvents[0].id, seconds: creation.seconds, nanos: creation.nanoseconds };
    const snapshot = resolve(localDir, `${run}-legacy-proof.json`);
    if (phase === "legacy") {
      expect(events).toHaveLength(1);
      expect(pointer.exists()).toBe(false);
      expect(movement.monto).toBe(25);
      writeFileSync(snapshot, JSON.stringify(key), { mode: 0o600, flag: "wx" });
    } else {
      expect(key).toEqual(JSON.parse(readFileSync(snapshot, "utf8")));
      expect(movement.monto).toBe(30);
      expect(events).toHaveLength(2);
      const link = pointer.data();
      expect(link?.version).toBe(1);
      expect(events.find(event => event.id === link?.eventoId)?.data()).toMatchObject({
        version: 1, actorUid: uid, accion: "editado", antes: { monto: 25, creadoEn: creation }, despues: movement,
      });
    }
    info.annotations.push({ type: "actual", description: `Fase ${phase}: fuente única, creación y auditoría verificadas desde Firestore.` });
  }, phase);
});
