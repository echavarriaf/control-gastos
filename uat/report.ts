import { writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { cases } from "./catalog";
import { localEmulator } from "./emulator";
import { localDir, privateDirectory } from "./local-state";

const cell = (value: string) => value.replaceAll("|", "\\|").replace(/[\r\n]/g, " ");

export default class AcceptanceReport implements Reporter {
  private rows: string[] = [];
  private seen = new Set<string>();

  onTestEnd(test: TestCase, result: TestResult) {
    const id = test.title.split(" ")[0] as keyof typeof cases;
    this.seen.add(id);
    const notes = (type: string) => result.annotations.filter(note => note.type === type).map(note => note.description ?? "");
    const status = result.status === "passed" ? "PASS" : result.status === "skipped"
      ? notes("blocked").length ? "BLOCKED" : "NOT_TESTED" : "FAIL";
    const failedAt = result.error?.stack?.match(/(?:^|\/)uat\/([a-z.-]+\.ts):(\d+):\d+/m);
    const location = failedAt ? `uat/${failedAt[1]}:${failedAt[2]}` : null;
    const browser = [test.parent.project()?.name ?? "—", ...notes("browser")].join(" ");
    const version = notes("version").at(-1) ?? "No consultada";
    const actual = notes("blocked")[0] ?? notes("actual").at(-1)
      ?? (localEmulator ? result.error?.message?.split("\n")[0] : undefined)
      ?? (status === "PASS" ? "Aserciones satisfechas." : status === "FAIL"
        ? `No se completaron las aserciones.${location ? ` Comprobación: ${location}.` : ""}` : "No ejecutado.");
    const basename = test.id.replace(/[^a-zA-Z0-9_-]/g, "");
    let artifacts = "";
    if (status === "FAIL") {
      privateDirectory();
      const tracePath = resolve(localDir, `trace-${basename}.json`);
      const sanitizeSteps = (steps: TestResult["steps"]): object[] => steps.map(step => ({
        category: step.category, durationMs: step.duration, failed: !!step.error, steps: sanitizeSteps(step.steps),
      }));
      // Exclude request bodies, actual tokens, assertion output, titles and all browser storage.
      writeFileSync(tracePath, JSON.stringify({ id, browser, location, checkpoints: notes("checkpoint"), steps: sanitizeSteps(result.steps) }, null, 2), { mode: 0o600 });
      const screenshot = notes("screenshot")[0] ?? (localEmulator ? result.attachments.find(file => file.name === "screenshot")?.path : undefined);
      const nativeTrace = localEmulator ? result.attachments.find(file => file.name === "trace")?.path : undefined;
      artifacts = `[traza](${relative(localDir, nativeTrace ?? tracePath)})${screenshot ? ` · [captura](${relative(localDir, screenshot)})` : ""}`;
    }
    this.rows.push(`| ${[id, notes("expected")[0] ?? cases[id] ?? test.title, status, actual, browser, version, artifacts].map(cell).join(" | ")} |`);
    process.stdout.write(`${status} ${id} · ${browser}\n`);
  }

  onEnd() {
    if (this.rows.length === 0) return; // Discovery (--list) must preserve actual evidence.
    privateDirectory();
    for (const [id, expected] of Object.entries(cases)) {
      if (!this.seen.has(id)) this.rows.push(`| ${id} | ${expected} | NOT_TESTED | Caso no ejecutado en esta fase. | — | — | — |`);
    }
    const mode = localEmulator ? "emulator" : process.env.UAT_MODE === "login" ? "login"
      : process.env.UAT_MODE === "password" ? "password" : process.env.UAT_MODE === "write" ? "write"
        : process.env.UAT_MODE === "transition" ? "transition"
          : process.env.UAT_MODE === "client-rollout" ? `client-rollout-${process.env.UAT_CLIENT_PHASE === "v1" ? "v1" : "legacy"}` : "read";
    const report = [
      localEmulator ? "# Aceptación automatizada en emulador" : "# Aceptación automatizada de staging", "", new Date().toISOString(), "",
      ...(/^[A-Za-z0-9-]{8,40}$/.test(process.env.UAT_RUN_ID ?? "") ? [`ID de ejecución: \`${process.env.UAT_RUN_ID}\``, ""] : []),
      "| ID | Esperado | Estado | Resultado | Navegador | Versión de aplicación | Evidencia |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      ...this.rows, "", "## Seguimiento", "",
      "- Los FAIL enumerados arriba son regresiones o resultados no demostrados. BUG-UAT-001 es un defecto conocido.",
      "- Consulta la matriz consolidada para distinguir los PASS parciales y los pendientes de Safari real, cliente legacy auténtico, cambio de cuenta, push y actualización de pestaña anterior.",
      "- Las pruebas emuladas se ejecutan y registran por separado. No equivalen a validación con OAuth real ni con Firestore de staging.",
    ].join("\n");
    writeFileSync(resolve(localDir, `acceptance-${mode}.md`), report + "\n", { mode: 0o600 });
    process.stdout.write(`Informe: .uat-local/acceptance-${mode}.md\n`);
  }
}
