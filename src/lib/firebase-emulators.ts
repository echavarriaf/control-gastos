/** Emulator opt-in never accepts a real project, remote host or production runtime. */
export function validarEmuladoresLocales({ projectId, nodeEnv, authHost, firestoreHost }: {
  projectId: string | undefined;
  nodeEnv: string | undefined;
  authHost: string | undefined;
  firestoreHost: string | undefined;
}): void {
  if (nodeEnv === "production" || projectId !== "demo-presupuesto-e2e"
    || authHost !== "127.0.0.1:9099" || firestoreHost !== "127.0.0.1:8085") {
    throw new Error("Los emuladores E2E requieren desarrollo, proyecto demo y puertos locales explícitos.");
  }
}
