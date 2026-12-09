import { readFileSync } from "node:fs";
const final = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
const transition = readFileSync(new URL("../firestore.transition.rules", import.meta.url), "utf8");
const gate = "function auditoriaObligatoria() { return true; }";
if (final.split(gate).length !== 2 || transition !== final.replace(gate, "function auditoriaObligatoria() { return false; }")) {
  throw new Error("Las reglas transitorias deben diferir de las definitivas únicamente en la activación de auditoría.");
}
console.log("Reglas definitivas/transitorias sincronizadas; auditoría obligatoria habilitada solo en las definitivas.");
