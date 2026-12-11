import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { checkpoint, failureArtifact, fingerprint, isolatedBrowser, readFirestore } from "./browser";
import { signInAutomation } from "./password-login";
import { database, documents, origin, tokenUid, uidPattern } from "./identity";

test("UAT-AUTH-PASSWORD sesión exclusiva de staging y denegación entre usuarios", async ({ browser }, info) => {
  const hash = fingerprint(info);
  const owner = process.env.UAT_ISOLATION_OWNER_UID ?? "";
  if (!uidPattern.test(owner)) throw new Error("Falta el UID de la comprobación de aislamiento.");

  const session = await isolatedBrowser(browser, info, "password");
  const { page } = session;
  try {
    const expectedUid = await signInAutomation(page, hash);
    if (expectedUid === owner) throw new Error("La identidad de automatización coincide con el otro UID.");
    checkpoint(info, "SDK oficial autenticó el UID dedicado con el proveedor password.");
    await session.open();
    const { uid, token } = await session.verifySession();
    expect(uid === expectedUid && tokenUid(token) === uid).toBe(true);
    const headers = { Authorization: `Bearer ${token}` };
    const grant = await fetch(`${documents}/allowedUsers/${uid}`, { headers, redirect: "error" });
    expect(grant.status).toBe(200);
    const allowed = await grant.json();
    expect(allowed.fields.rol.stringValue === "usuario" && allowed.fields.activo.booleanValue === true).toBe(true);
    await expect(page.getByText("No hay tarjetas configuradas", { exact: true })).toBeVisible();
    const bank = await fetch(origin + "/api/account/expense", { headers, redirect: "error" });
    expect(bank.status).toBe(200);
    expect((await bank.json()).cuenta).toBeNull();

    const inventory = JSON.parse(readFileSync(process.env.UAT_EXISTING_DOCS_FILE ?? "", "utf8")) as Record<string, string>;
    const otherDoc = Object.keys(inventory).find(name => name.startsWith(`${database}/documents/users/${owner}/gastos/`));
    if (!otherDoc) throw new Error("Falta una ruta verificada del otro UID.");
    const protectedId = otherDoc.split("/").at(-1)!;
    if (!uidPattern.test(protectedId)) throw new Error("Ruta de aislamiento inválida.");
    const deniedRead = await fetch(`${documents}/users/${owner}/gastos/${protectedId}`, { headers, redirect: "error" });
    expect(deniedRead.status).toBe(403);
    // An update to a fresh random path with exists=true cannot create a document even if misconfigured.
    const testId = "uat-never-existing-" + randomUUID();
    expect(await readFirestore(uid, token, "gastos", testId)).toBeNull();
    const deniedUpdate = await fetch(`${documents}/users/${owner}/gastos/${testId}?currentDocument.exists=true&updateMask.fieldPaths=monto`, {
      method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { monto: { integerValue: "1" } } }), redirect: "error",
    });
    expect(deniedUpdate.status).toBe(403);
    info.annotations.push({ type: "actual", description: "Sesión password del UID dedicado, rol usuario activo, tarjetas vacías, banco sin configurar, lectura y actualización cruzadas HTTP 403." });
  } catch (error) { await failureArtifact(page, info); throw error; }
  finally { await session.context.close(); }
});
