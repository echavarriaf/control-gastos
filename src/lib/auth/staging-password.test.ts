import { afterEach, describe, expect, it, vi } from "vitest";
import type { Auth, User } from "firebase/auth";
import { stagingPasswordUid, stagingUatOrigin } from "./staging-password-config";

const sdk = vi.hoisted(() => ({ signIn: vi.fn(), beforeState: vi.fn() }));
vi.mock("firebase/auth", () => ({
  beforeAuthStateChanged: sdk.beforeState, signInWithEmailAndPassword: sdk.signIn,
}));

const uid = "uat-automation-1866ca171ca98da6f107";
const project = "presupuesto-staging";
const config = { enabled: "true", mode: "staging", project, origin: stagingUatOrigin, uid };
const optionedAuth = (projectId = project, currentUser: { uid: string } | null = null) =>
  ({ app: { options: { projectId } }, currentUser }) as Auth;

async function load(origin = stagingUatOrigin) {
  vi.stubEnv("NEXT_PUBLIC_APP_ENV", "staging");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", project);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", stagingUatOrigin);
  vi.stubEnv("NEXT_PUBLIC_STAGING_UAT_PASSWORD", "true");
  vi.stubEnv("NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID", uid);
  vi.stubGlobal("window", { location: { origin } });
  return import("./staging-password");
}

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Email/Password temporal de UAT-15", () => {
  it("exige bandera explícita, staging canónico y UID dedicado", () => {
    expect(stagingPasswordUid(config)).toBe(uid);
    expect(stagingPasswordUid({ ...config, enabled: undefined })).toBeNull();
    expect(stagingPasswordUid({ ...config, mode: "production" })).toBeNull();
    expect(stagingPasswordUid({ ...config, project: "control-gastos-f89e4" })).toBeNull();
    expect(stagingPasswordUid({ ...config, origin: "https://preview.vercel.app" })).toBeNull();
    expect(stagingPasswordUid({ ...config, uid: "uat-automation-otro" })).toBeNull();
  });

  it("bloquea un alias o proyecto ajeno y una sesión que continúa abierta", async () => {
    const { signInStagingPassword } = await load();
    await expect(signInStagingPassword(optionedAuth("demo-ajeno"), "uat@example.test", "fixture")).rejects.toThrow();
    await expect(signInStagingPassword(optionedAuth(project, { uid }), "uat@example.test", "fixture")).rejects.toThrow();
    vi.stubGlobal("window", { location: { origin: "https://preview.vercel.app" } });
    await expect(signInStagingPassword(optionedAuth(), "uat@example.test", "fixture")).rejects.toThrow();
    expect(sdk.signIn).not.toHaveBeenCalled();
    expect(sdk.beforeState).not.toHaveBeenCalled();
  });

  it.each([uid, "un-uid-ajeno"])("protege el estado de Auth antes de aceptar %s", async authenticatedUid => {
    const { signInStagingPassword } = await load();
    const remove = vi.fn();
    let guard: (user: User | null) => void = () => { throw new Error("Falta la guarda"); };
    sdk.beforeState.mockImplementation((_auth, callback) => { guard = callback; return remove; });
    sdk.signIn.mockImplementation(async () => { guard({ uid: authenticatedUid } as User); });
    const auth = optionedAuth();
    const action = signInStagingPassword(auth, "  uat@example.test ", "fixture");
    if (authenticatedUid === uid) await expect(action).resolves.toBeUndefined();
    else await expect(action).rejects.toThrow("Identidad ajena a la prueba.");
    expect(sdk.signIn).toHaveBeenCalledExactlyOnceWith(auth, "uat@example.test", "fixture");
    expect(remove).toHaveBeenCalledOnce();
  });
});
