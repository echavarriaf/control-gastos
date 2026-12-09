import { describe, expect, it } from "vitest";
import { validarEmuladoresLocales } from "./firebase-emulators";

const local = { projectId: "demo-presupuesto-e2e", nodeEnv: "development", authHost: "127.0.0.1:9099", firestoreHost: "127.0.0.1:8085" };
describe("Emulator isolation", () => {
  it("accepts only the explicit local demo environment", () => {
    expect(() => validarEmuladoresLocales(local)).not.toThrow();
  });
  it.each([
    { nodeEnv: "production" }, { projectId: "real-project" }, { projectId: undefined },
    { authHost: undefined }, { firestoreHost: undefined },
    { authHost: "example.com:9099" }, { firestoreHost: "example.com:8085" },
    { authHost: "127.0.0.1:9099@remote.invalid" },
  ])("rejects unsafe or incomplete configuration: %j", override => {
    expect(() => validarEmuladoresLocales({ ...local, ...override })).toThrow();
  });
});
