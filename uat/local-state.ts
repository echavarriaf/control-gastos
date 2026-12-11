import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { BrowserContext } from "@playwright/test";
import { keyFingerprint, origin, tokenUid } from "./identity";

type Snapshot = Awaited<ReturnType<BrowserContext["storageState"]>>;
type StoredAuth = { uid?: string; stsTokenManager?: { accessToken?: string } };
type OriginState = Snapshot["origins"][number] & { indexedDB?: { name: string; stores: { records: { value?: { fbase_key?: string; value?: StoredAuth } }[] }[] }[] };
type State = Omit<Snapshot, "origins"> & { origins: OriginState[] };
export const localDir = resolve(".uat-local");
const statePath = resolve(localDir, "storage.json");

export function privateDirectory() {
  mkdirSync(localDir, { recursive: true, mode: 0o700 });
  chmodSync(localDir, 0o700);
}

export function validateState(state: State, fingerprint: string) {
  const entries = state.origins.filter(entry => entry.origin === origin).map(entry => ({
    origin: entry.origin,
    localStorage: entry.localStorage.filter(item => item.name.startsWith("firebase:authUser:")),
    indexedDB: entry.indexedDB?.filter(db => db.name === "firebaseLocalStorageDb"),
  }));
  const candidates = entries.flatMap(entry => [
    ...entry.localStorage.filter(item => item.name.startsWith("firebase:authUser:"))
      .map(item => ({ key: item.name, value: JSON.parse(item.value) })),
    ...(entry.indexedDB ?? []).filter(db => db.name === "firebaseLocalStorageDb").flatMap(db =>
      db.stores.flatMap(store => store.records.map(record => ({
        key: record.value?.fbase_key,
        value: record.value?.value,
      })).filter(record => typeof record.key === "string" && record.key.startsWith("firebase:authUser:")))),
  ]);
  const identities = candidates.map(({ key, value }) => {
    const uid = typeof value?.stsTokenManager?.accessToken === "string" && tokenUid(value.stsTokenManager.accessToken);
    return uid && uid === value.uid && keyFingerprint(key?.split(":")[2] ?? "") === fingerprint ? uid : null;
  });
  if (!identities.length || !identities[0] || identities.some(uid => uid !== identities[0])) {
    throw new Error("Estado local ausente, ambiguo o ajeno a Firebase Staging.");
  }
  return { uid: identities[0], state: { cookies: [], origins: entries } };
}

export function saveState(state: State, fingerprint: string) {
  const verified = validateState(state, fingerprint);
  privateDirectory();
  const fdMode = { mode: 0o600, flag: "wx" };
  // Never overwrite a previously saved account implicitly.
  writeFileSync(statePath, JSON.stringify(verified.state), fdMode);
}

export function loadState(fingerprint: string) {
  if ((statSync(statePath).mode & 0o077) !== 0) throw new Error("El estado debe tener permisos 0600.");
  return validateState(JSON.parse(readFileSync(statePath, "utf8")), fingerprint);
}
