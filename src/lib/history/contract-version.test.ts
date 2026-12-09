import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/version/route";
import { AUDIT_CONTRACT_VERSION } from "./contract-version";
afterEach(() => vi.unstubAllEnvs());
describe("Audit rollout artifacts", () => {
  it("keeps transition rules identical to final rules except for the explicit enforcement gate", () => {
    const final = readFileSync("firestore.rules", "utf8");
    expect(final.match(/function auditoriaObligatoria\(\) \{ return true; \}/g)).toHaveLength(1);
    expect(readFileSync("firestore.transition.rules", "utf8")).toBe(final.replace("function auditoriaObligatoria() { return true; }", "function auditoriaObligatoria() { return false; }"));
  });
  it("reports deployed protocol and commit without caching the version marker", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "verified-sha");
    const response = GET();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ auditContract: AUDIT_CONTRACT_VERSION, commit: "verified-sha" });
  });
});
