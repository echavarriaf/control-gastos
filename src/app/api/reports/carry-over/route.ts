import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { validarOpcionesArrastres } from "@/lib/reports/carry-over-report";
import { cargarHistorialArrastres, ErrorReporteArrastres } from "@/lib/reports/carry-over-server";
import { esIdDocumento } from "@/lib/movement-trash/types";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" } });
export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/)?.[1];
  if (!token) return json({ error: "Autenticación requerida." }, 401);
  let uid: string;
  try { uid = (await getAdminAuth().verifyIdToken(token, true)).uid; if (!esIdDocumento(uid)) throw new Error(); }
  catch { return json({ error: "Sesión inválida." }, 401); }
  try {
    let opciones;
    try { opciones = validarOpcionesArrastres(request.nextUrl.searchParams); }
    catch (e) { return json({ error: e instanceof Error ? e.message : "Filtros inválidos." }, 400); }
    return json(await cargarHistorialArrastres(getAdminDb(), uid, opciones));
  } catch (e) {
    if (e instanceof ErrorReporteArrastres) return json({ error: e.message }, e.status);
    console.error("No se pudo consultar el historial de arrastres", e);
    return json({ error: "No se pudo completar el reporte. Intenta un intervalo menor o vuelve a intentarlo." }, 500);
  }
}
