import { afterEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { NextRequest } from "next/server";
import { hashPublicApiKey, resolverEntornoFirebase } from "../firebase-environment";
import { GET as workerConfig } from "@/app/api/push/worker-config/route";
import vercel from "../../../vercel.json";
import vercelStaging from "../../../vercel.staging.json";

const project = "presupuesto-stg-fixture";
const host = "presupuesto-stg-fixture.vercel.app";
const apiKey = "synthetic-client-key";
const env: Record<string, string | undefined> = {
  APP_ENV: "staging",
  NEXT_PUBLIC_APP_ENV: "staging",
  STAGING_FIREBASE_PROJECT_ID: project,
  FIREBASE_ADMIN_PROJECT_ID: project,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  NEXT_PUBLIC_FIREBASE_API_KEY: apiKey,
  STAGING_FIREBASE_WEB_API_KEY_SHA256: hashPublicApiKey(apiKey),
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:synthetic",
  STAGING_APP_HOST: host,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: host,
  NEXT_PUBLIC_APP_URL: `https://${host}`,
  FIREBASE_ADMIN_CLIENT_EMAIL: `fixture@${project}.iam.gserviceaccount.com`,
  FIREBASE_ADMIN_PRIVATE_KEY: "inert-fixture-server-key",
};

const controls = vi.hoisted(() => ({ admin: vi.fn(), dispatch: vi.fn(), request: vi.fn(), app: vi.fn(), messaging: vi.fn() }));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: controls.admin, getAdminAuth: controls.admin, getAdminMessaging: controls.messaging, getFirebaseAdminApp: controls.app,
}));
vi.mock("node:https", async importOriginal => ({
  ...await importOriginal<typeof import("node:https")>(), request: controls.request,
}));
vi.mock("@/lib/push/evaluate-user-alerts", () => ({ evaluarAlertasUsuario: controls.dispatch }));
vi.mock("@/lib/app-environment", () => ({ esStaging: true }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function useStagingEnv(overrides: Record<string, string | undefined> = {}) {
  for (const [name, value] of Object.entries({ ...env, ...overrides })) vi.stubEnv(name, value);
}

describe("Firebase isolation before build and Admin access", () => {
  it("accepts verified staging with manual delivery disabled", () => {
    expect(resolverEntornoFirebase(env)).toEqual({ projectId: project, staging: true, manualPush: false });
  });

  it.each([
    ["production project even when all project IDs agree", { STAGING_FIREBASE_PROJECT_ID: "control-gastos-f89e4", FIREBASE_ADMIN_PROJECT_ID: "control-gastos-f89e4", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "control-gastos-f89e4" }],
    ["different Admin project", { FIREBASE_ADMIN_PROJECT_ID: "other-admin-project" }],
    ["service account from another project", { FIREBASE_ADMIN_CLIENT_EMAIL: "fixture@other-admin-project.iam.gserviceaccount.com" }],
    ["mismatched web key", { NEXT_PUBLIC_FIREBASE_API_KEY: "unverified-key" }],
    ["unrelated OAuth host", { NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "other.firebaseapp.com" }],
    ["wrong app ID", { NEXT_PUBLIC_FIREBASE_APP_ID: "1:456:web:other" }],
    ["crossed modes", { APP_ENV: "production" }],
    ["emulator host", { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }],
    ["cron", { CRON_SECRET: "configured-cron" }],
    ["Storage bucket", { NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "other.firebasestorage.app" }],
    ["unscoped manual push", { NEXT_PUBLIC_STAGING_MANUAL_PUSH: "true" }],
  ])("rejects %s", (_label, overrides) => {
    expect(() => resolverEntornoFirebase({ ...env, ...overrides })).toThrow();
  });

  it("preserves production defaults and rejects production on Preview", () => {
    const base = { NEXT_PUBLIC_FIREBASE_PROJECT_ID: "control-gastos-f89e4", FIREBASE_ADMIN_PROJECT_ID: "control-gastos-f89e4" };
    expect(resolverEntornoFirebase(base)).toMatchObject({ staging: false });
    expect(() => resolverEntornoFirebase({ ...base, VERCEL_ENV: "preview" })).toThrow(/Preview/);
    expect(() => resolverEntornoFirebase({ ...base, NEXT_PUBLIC_STAGING_UAT_PASSWORD: "true" })).toThrow(/Email\/Password/);
    expect(() => resolverEntornoFirebase({ ...env, NEXT_PUBLIC_STAGING_UAT_PASSWORD: "true" })).toThrow(/Email\/Password/);
  });

  it("uses a different deployment configuration for staging", () => {
    expect(vercel.crons).toHaveLength(1);
    expect(vercelStaging).not.toHaveProperty("crons");
    expect(vercelStaging.buildCommand).toBe("npm run build:staging");
  });

  it("allows the UAT-15 flag only for the exact staging project, host and automation UID", () => {
    const canonical = {
      ...env, STAGING_FIREBASE_PROJECT_ID: "presupuesto-staging", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "presupuesto-staging",
      FIREBASE_ADMIN_PROJECT_ID: "presupuesto-staging", STAGING_APP_HOST: "presupuesto-staging.vercel.app",
      NEXT_PUBLIC_APP_URL: "https://presupuesto-staging.vercel.app",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "presupuesto-staging.vercel.app",
      FIREBASE_ADMIN_CLIENT_EMAIL: "fixture@presupuesto-staging.iam.gserviceaccount.com",
      NEXT_PUBLIC_STAGING_UAT_PASSWORD: "true",
      NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID: "uat-automation-1866ca171ca98da6f107",
    };
    expect(resolverEntornoFirebase(canonical)).toMatchObject({ staging: true, manualPush: false });
    expect(() => resolverEntornoFirebase({ ...canonical, NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID: "otro-uid" })).toThrow(/Email\/Password/);
  });
});

describe("staging push isolation", () => {
  it("serves a disabled worker config without copying Admin credentials", async () => {
    useStagingEnv();
    const response = workerConfig();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("= null;");
  });

  it("disables cron, automatic evaluation and unauthorised testing before data access", async () => {
    useStagingEnv();
    const request = new NextRequest(`https://${host}`);
    const { GET: cron } = await import("@/app/api/cron/push-evaluate/route");
    const { POST: evaluate } = await import("@/app/api/push/evaluate/route");
    const { POST: testPush } = await import("@/app/api/push/test/route");

    expect((await cron(request)).status).toBe(404);
    expect((await evaluate(request)).status).toBe(404);
    expect((await testPush(request)).status).toBe(404);
    expect(controls.admin).not.toHaveBeenCalled();
    expect(controls.dispatch).not.toHaveBeenCalled();
  });

  it("requires an explicit secret and refuses any device other than the configured active installation", async () => {
    const secret = "fixture-secret-only-for-this-vitest-case-123";
    useStagingEnv({
      NEXT_PUBLIC_STAGING_MANUAL_PUSH: "true",
      STAGING_PUSH_TEST_SECRET: secret,
      STAGING_PUSH_TEST_UID: "synthetic-uid",
      STAGING_PUSH_TEST_INSTALLATION_ID: "fixture-installation-12",
      NEXT_PUBLIC_FIREBASE_VAPID_KEY: "fixture-vapid",
    });
    const { POST: testPush } = await import("@/app/api/push/test/route");
    const headers = { origin: `https://${host}` };
    expect((await testPush(new NextRequest(`https://${host}`, { headers }))).status).toBe(403);
    expect(controls.admin).not.toHaveBeenCalled();
    const collection = vi.fn();
    const doc = vi.fn(() => ({ get: async () => ({ data: () => ({ uid: "synthetic-uid", activo: true, installationId: "otro-dispositivo" }) }) }));
    controls.admin.mockReturnValue({ collection, doc });
    const response = await testPush(new NextRequest(`https://${host}`, { headers: { ...headers, authorization: `Bearer ${secret}` } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ dispositivos: 0, enviadas: 0 });
    expect(doc).toHaveBeenCalledExactlyOnceWith("users/synthetic-uid/notificationDevices/fixture-installation-12");
    expect(collection).not.toHaveBeenCalled();
    const worker = await workerConfig().text();
    expect(worker).toContain(project);
    expect(worker).not.toContain(secret);
    expect(worker).not.toContain(env.FIREBASE_ADMIN_PRIVATE_KEY);
  });

  it.each([200, 503, 0])("sends one request, even on FCM status or transport outcome %s", async fcmStatus => {
    const secret = "fixture-secret-only-for-staging-test-123";
    const uid = "synthetic-uid";
    const installationId = "fixture-installation-12";
    useStagingEnv({
      NEXT_PUBLIC_STAGING_MANUAL_PUSH: "true", STAGING_PUSH_TEST_UID: uid,
      STAGING_PUSH_TEST_INSTALLATION_ID: installationId, STAGING_PUSH_TEST_SECRET: secret,
      NEXT_PUBLIC_FIREBASE_VAPID_KEY: "fixture-vapid",
    });
    const { POST: testPush } = await import("@/app/api/push/test/route");
    const { GET: cron } = await import("@/app/api/cron/push-evaluate/route");
    const { POST: evaluate } = await import("@/app/api/push/evaluate/route");
    const doc = vi.fn(() => ({ get: async () => ({ id: installationId, data: () => ({ uid, installationId, activo: true }) }) }));
    controls.admin.mockReturnValue({ doc });
    controls.app.mockReturnValue({ options: {
      projectId: project, credential: { getAccessToken: async () => ({ access_token: "fixture-access-token" }) },
    } });
    const outbound = new EventEmitter();
    const end = vi.fn();
    controls.request.mockImplementation((_url, _options, onResponse) => {
      end.mockImplementation(() => {
        if (fcmStatus === 0) outbound.emit("error", new Error("fixture socket closed"));
        else onResponse({ statusCode: fcmStatus, resume: () => {} });
      });
      return Object.assign(outbound, { end });
    });
    const request = new NextRequest(`https://${host}`, {
      headers: { origin: `https://${host}`, authorization: `Bearer ${secret}` },
    });
    expect((await cron(request)).status).toBe(404);
    expect((await evaluate(request)).status).toBe(404);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const response = testPush(request);
      await vi.advanceTimersByTimeAsync(3_000);
      const result = await response;
      const ok = fcmStatus === 200;
      expect(result.status).toBe(ok ? 200 : 502);
      expect(await result.json()).toMatchObject({ dispositivos: 1, enviadas: ok ? 1 : 0, fcmStatus });
      expect(controls.request).toHaveBeenCalledExactlyOnceWith(
        new URL(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`),
        expect.objectContaining({ method: "POST", agent: false }),
        expect.any(Function),
      );
      expect(end).toHaveBeenCalledTimes(1);
      expect(JSON.parse(end.mock.calls[0][0])).toMatchObject({ message: { fid: installationId, data: { url: "/" } } });
      expect(controls.messaging).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
