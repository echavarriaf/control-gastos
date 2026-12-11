import { describe, expect, it } from "vitest";
import { database, documents, firestore, keyFingerprint, origin, project, scopedFixtureMutations, stageVersion, stagingRequestAllowed, tokenUid } from "../../../uat/identity";
import { validateState } from "../../../uat/local-state";

const key = "synthetic-sdk-key";
const hash = keyFingerprint(key);
const bearer = (audience = project, uid = "uat-synthetic") => {
  const claims = { aud: audience, iss: `https://securetoken.google.com/${audience}`, sub: uid };
  return `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.synthetic`;
};
const allowed = (url: string, method = "GET", mode: "login" | "read" | "write" = "read", authorization?: string) =>
  stagingRequestAllowed(new URL(url), method, mode, hash, authorization);
const channel = (rpc: "Listen" | "Write", name = database) =>
  `${firestore}/google.firestore.v1.Firestore/${rpc}/channel?database=${encodeURIComponent(name)}`;

describe("TASK-018 isolation", () => {
  it("requires the staging audit contract and an HTTPS allowlisted origin", () => {
    expect(stageVersion({ environment: "staging", auditContract: 1, commit: "" })?.commit).toBeNull();
    expect(stageVersion({ environment: "staging", auditContract: 2 })).toBeNull();
    expect(stageVersion({ auditContract: 1 })).toBeNull();
    expect(allowed(origin + "/api/version")).toBe(true);
    expect(allowed(origin + ".example.test/api/version")).toBe(false);
    expect(allowed("http://presupuesto-staging.vercel.app/api/version")).toBe(false);
    expect(allowed("https://control-gastos.vercel.app/")).toBe(false);
  });

  it("separates read-only, manual OAuth and authorized financial transport", () => {
    expect(allowed(channel("Listen"), "POST")).toBe(true);
    expect(allowed(channel("Write"), "POST")).toBe(false);
    expect(allowed(channel("Write"), "POST", "login")).toBe(false);
    expect(allowed(channel("Write"), "POST", "write")).toBe(true);
    expect(allowed(channel("Write", "projects/other-project/databases/(default)"), "POST", "write")).toBe(false);
    expect(allowed(channel("Listen") + "&database=projects/other-project/databases/(default)", "POST")).toBe(false);
    expect(allowed(origin + "/api/account/expense")).toBe(false); // legacy backfill can write
    expect(allowed(origin + "/api/account/expense", "PUT")).toBe(false);
    expect(allowed(origin + "/api/admin/access-requests", "POST", "write")).toBe(false);
    expect(allowed(origin + "/api/push/test", "POST", "write")).toBe(false);
    expect(allowed("https://accounts.google.com/", "GET", "login")).toBe(true);
    expect(allowed("https://accounts.google.com/")).toBe(false);
  });

  it("pins Identity Toolkit and token renewal to the independently verified web key", () => {
    expect(allowed(`https://securetoken.googleapis.com/v1/token?key=${key}`, "POST")).toBe(true);
    expect(allowed("https://securetoken.googleapis.com/v1/token?key=wrong", "POST")).toBe(false);
    expect(allowed(`https://securetoken.googleapis.com/v1/token?key=${key}&key=wrong`, "POST")).toBe(false);
    const signIn = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${key}`;
    expect(allowed(signIn, "POST")).toBe(false);
    expect(allowed(signIn, "POST", "login")).toBe(true);
    expect(tokenUid(bearer())).toBe("uat-synthetic");
    expect(tokenUid(bearer("other-project"))).toBeNull();
    expect(allowed(origin + "/api/reports/carry-over", "GET", "read", `Bearer ${bearer("other-project")}`)).toBe(false);
  });

  it.each([
    ["getProjectConfig", "GET", "POST"],
    ["createAuthUri", "POST", "GET"],
  ])("allows v3 %s only in interactive login with the staging key and exact method", (path, method, wrongMethod) => {
    const endpoint = `https://www.googleapis.com/identitytoolkit/v3/relyingparty/${path}`;
    const request = `${endpoint}?key=${key}`;
    expect(allowed(request, method, "login")).toBe(true);
    expect(allowed(request, wrongMethod, "login")).toBe(false);
    expect(allowed(request, "HEAD", "login")).toBe(false);
    expect(allowed(request, method, "read")).toBe(false);
    expect(allowed(request, method, "write")).toBe(false);
    expect(allowed(endpoint, method, "login")).toBe(false);
    expect(allowed(`${endpoint}?key=another-project-key`, method, "login")).toBe(false);
    expect(allowed(`${request}&key=another-project-key`, method, "login")).toBe(false);
    expect(allowed(request.replace("www.googleapis.com", "www.googleapis.com.example.test"), method, "login")).toBe(false);
    expect(allowed(request, method, "login", `Bearer ${bearer("control-gastos-f89e4")}`)).toBe(false);
  });

  it("does not allow any other Identity Toolkit v3 operation", () => {
    expect(allowed(`https://www.googleapis.com/identitytoolkit/v3/relyingparty/verifyAssertion?key=${key}`, "POST", "login")).toBe(false);
  });

  it("restricts password login to the dedicated staging mode and keeps writes disabled", () => {
    const endpoint = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";
    const testRequest = `${endpoint}?key=${key}`;
    const permits = (url: string, method = "POST") => stagingRequestAllowed(new URL(url), method, "password", hash);
    expect(permits(testRequest)).toBe(true);
    expect(permits(testRequest, "GET")).toBe(false);
    expect(permits(`${endpoint}?key=other-project`)).toBe(false);
    expect(permits(testRequest.replace("signInWithPassword", "signUp"))).toBe(false);
    expect(permits(documents + ":commit")).toBe(false);
    for (const mode of ["login", "read", "write"] as const) expect(allowed(testRequest, "POST", mode)).toBe(false);
  });

  it("allows the SDK transaction transport and rejects preexisting or shared mutations", () => {
    expect(allowed(documents + ":batchGet", "POST")).toBe(true);
    expect(allowed(documents + ":commit", "POST")).toBe(false);
    expect(allowed(documents + ":commit", "POST", "write")).toBe(true);
    const uid = "test-uid";
    const root = `${database}/documents/users/${uid}`;
    const protectedDoc = `${root}/gastos/manual`;
    const existing = new Set([protectedDoc]);
    const body = (name: string) => JSON.stringify({ writes: [{ update: { name } }] });
    expect(scopedFixtureMutations(body(`${root}/gastos/new`), false, uid, existing)).toBe(true);
    expect(scopedFixtureMutations(body(protectedDoc), false, uid, existing)).toBe(false);
    expect(scopedFixtureMutations(body(`${root}/cuentas/cuenta-gastos`), false, uid, existing)).toBe(false);
    expect(scopedFixtureMutations(body(`${root}/configuracion/presupuestoFelo`), false, uid, existing)).toBe(false);
    expect(scopedFixtureMutations(body(`${database}/documents/users/other/gastos/new`), false, uid, existing)).toBe(false);
    expect(scopedFixtureMutations(JSON.stringify({ writes: [{ delete: `${root}/gastos/new` }] }), false, uid, existing)).toBe(false);
    expect(scopedFixtureMutations(new URLSearchParams({ req0___data__: body(`${root}/gastos/new`) }).toString(), true, uid, existing)).toBe(true);
  });

  it("permits only first-time audited system categories for a dedicated account", () => {
    const uid = "uat-automation-0123456789abcdefabcd";
    const root = `${database}/documents/users/${uid}`;
    const name = `${root}/categoriasTarjeta/gas`;
    const create = { update: { name, fields: { esSistema: { booleanValue: true } } }, currentDocument: { exists: false } };
    const pointer = { update: { name: `${root}/auditoriaFinanciera/categoriasTarjeta/documentos/gas` } };
    const allowed = (writes: object[], existing = new Set<string>()) =>
      scopedFixtureMutations(JSON.stringify({ writes }), false, uid, existing);
    expect(allowed([create, pointer])).toBe(true);
    expect(allowed([pointer])).toBe(false);
    expect(allowed([create, pointer], new Set([name]))).toBe(false);
    expect(allowed([{ ...create, currentDocument: { exists: true } }, pointer])).toBe(false);
  });

  it("imports only the staging Firebase session and rejects mixed UIDs and mismatched projects", () => {
    const record = (audience = project, uid = "uat-synthetic") => ({
      name: `firebase:authUser:${key}:[DEFAULT]`,
      value: JSON.stringify({ uid, stsTokenManager: { accessToken: bearer(audience, uid) } }),
    });
    const session = (localStorage: ReturnType<typeof record>[]) => ({ cookies: [], origins: [
      { origin, localStorage },
      { origin: "https://accounts.google.com", localStorage: [] },
    ] });
    const result = validateState(session([record(), { name: "financial-private-draft", value: "synthetic draft" }]), hash);
    expect(result.uid).toBe("uat-synthetic");
    expect(result.state.origins).toHaveLength(1);
    expect(result.state.origins[0].localStorage).toEqual([record()]);
    expect(() => validateState(session([record(), record(project, "another-uid")]), hash)).toThrow();
    expect(() => validateState(session([record("other-project")]), hash)).toThrow();
    expect(() => validateState(session([record()]), keyFingerprint("other-key"))).toThrow();
  });
});
