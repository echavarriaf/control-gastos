import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { ErrorPlan, guardarPlan, listarPlanes } from "@/lib/budget/installments/server";
import { idCuotas } from "@/lib/budget/installments/domain";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, max-age=0" } }); }
async function ejecutar(request: NextRequest, guardar: boolean) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/)?.[1];
  if (!token) return json({ error: "Autenticación requerida." }, 401);
  let uid: string;
  try { uid = (await getAdminAuth().verifyIdToken(token, true)).uid; if (!idCuotas(uid)) throw new Error(); }
  catch { return json({ error: "Sesión inválida." }, 401); }
  try {
    if (!guardar) return json({ planes: await listarPlanes(getAdminDb(), uid) });
    if (Number(request.headers.get("content-length")) > 500_000) return json({ error: "Plan demasiado grande." }, 413);
    const text = await request.text();
    if (text.length > 500_000) return json({ error: "Plan demasiado grande." }, 413);
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ErrorPlan("Solicitud inválida.");
    const r = body as Record<string, unknown>;
    if (Object.keys(r).some(k => !["id", "revision", "datos"].includes(k))) throw new ErrorPlan("Campos inválidos.");
    return json({ plan: await guardarPlan(getAdminDb(), uid, r.id, r.revision, r.datos) });
  } catch (e) {
    if (e instanceof ErrorPlan) return json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return json({ error: "Solicitud inválida." }, 400);
    console.error("No se pudo completar la operación de cuotas", e);
    return json({ error: "No se pudo completar la operación. Actualiza antes de reintentar." }, 500);
  }
}
export const GET = (request: NextRequest) => ejecutar(request, false);
export const PUT = (request: NextRequest) => ejecutar(request, true);
