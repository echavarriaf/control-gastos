import { test } from "@playwright/test";
import { fingerprint, isolatedBrowser } from "./browser";
import { saveState } from "./local-state";

test("Inicio interactivo de Google para la cuenta autorizada de Staging", async ({ browser }, info) => {
  const hash = fingerprint(info);
  const session = await isolatedBrowser(browser, info, "login", false);
  try {
    await session.open();
    process.stdout.write("Inicia sesión manualmente en la ventana de Chromium con tu cuenta de prueba ya autorizada.\n");
    await session.page.getByRole("tab", { name: "Comida y Gas", exact: true }).waitFor({ timeout: 600_000 });
    const verified = await session.verifySession();
    if (process.env.UAT_WRITE_UID && verified.uid !== process.env.UAT_WRITE_UID) {
      throw new Error("La sesión no corresponde a la cuenta de staging autorizada.");
    }
    saveState(await session.context.storageState({ indexedDB: true }), hash);
    process.stdout.write("Estado de Staging guardado localmente con permisos 0600.\n");
  } finally { await session.context.close(); }
});
