"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { onSnapshot, query, orderBy, limit } from "firebase/firestore";
import { getUserCollection } from "@/lib/firestore/user-paths";
import { useAuth } from "@/contexts/AuthContext";
import type { DatosPlanCuotas, PlanCuotas } from "@/lib/budget/installments/types";
import { validarPlanCuotas } from "@/lib/budget/installments/domain";
export type PlanConRevision = PlanCuotas & { revision: number };
export function useInstallmentPlans() {
  const { user, authorized } = useAuth();
  const uid = authorized ? user?.uid ?? null : null;
  const [datos, setDatos] = useState<{ uid: string | null; planes: PlanConRevision[]; cargando: boolean; error: string | null }>({ uid: null, planes: [], cargando: true, error: null });
  const [version, setVersion] = useState(0);
  const [operacion, setOperacion] = useState<string | null>(null);
  const [errorOperacion, setErrorOperacion] = useState<{ uid: string; mensaje: string } | null>(null);
  const bloqueo = useRef(false);
  useEffect(() => {
    if (!uid || !user) return;
    let activo = true;
    let consultando = false;
    let repetir = false;
    let errorEscucha: string | null = null;
    const abort = new AbortController();
    async function cargar() {
      if (consultando) { repetir = true; return; }
      consultando = true;
      try {
        const token = await user!.getIdToken();
        const res = await fetch("/api/cards/installments", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: abort.signal });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "No se pudieron cargar los planes.");
        if (!Array.isArray(payload.planes)) throw new Error("Respuesta de planes inválida.");
        const planes = payload.planes.map((p: PlanConRevision) => {
          const { id, revision, ...resto } = p;
          if (typeof id !== "string" || !Number.isSafeInteger(revision)) throw new Error("Plan inválido.");
          return { ...validarPlanCuotas(resto), id, revision };
        });
        if (activo) setDatos({ uid, planes, cargando: false, error: errorEscucha });
      } catch (e) { if (activo) setDatos({ uid, planes: [], cargando: false, error: e instanceof Error ? e.message : "No se pudieron cargar los planes." }); }
      finally { consultando = false; if (repetir && activo) { repetir = false; void cargar(); } }
    }
    void cargar();
    // Every application plan write appends audit atomically. The existing owner
    // history listener invalidates API data without granting direct plan access.
    const cancelar = onSnapshot(query(getUserCollection(uid, "historialCambios"), orderBy("fecha", "desc"), limit(1)), () => {
      errorEscucha = null; void cargar();
    }, () => {
      errorEscucha = "No se puede verificar la actualización de los planes. Actualiza la sesión.";
      if (activo) setDatos({ uid, planes: [], cargando: false, error: errorEscucha });
    });
    const timer = window.setInterval(cargar, 30_000);
    window.addEventListener("focus", cargar);
    return () => { activo = false; cancelar(); abort.abort(); window.clearInterval(timer); window.removeEventListener("focus", cargar); };
  }, [uid, user, version]);
  const guardar = async (id: string, revision: number, input: DatosPlanCuotas): Promise<boolean> => {
    if (!user || !uid || bloqueo.current) return false;
    bloqueo.current = true; setOperacion(id); setErrorOperacion(null);
    try {
      const validado = validarPlanCuotas(input);
      const token = await user.getIdToken();
      const response = await fetch("/api/cards/installments", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id, revision, datos: validado }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "No se pudo guardar el plan.");
      setDatos(actual => actual.uid === uid ? { ...actual, planes: [...actual.planes.filter(p => p.id !== id), { ...validado, id, revision: revision + 1 }] } : actual);
      setVersion(v => v + 1); return true;
    } catch (e) { setErrorOperacion({ uid, mensaje: e instanceof Error ? e.message : "No se pudo guardar el plan." }); return false; }
    finally { bloqueo.current = false; setOperacion(null); }
  };
  const reintentar = useCallback(() => setVersion(v => v + 1), []);
  return { scope: uid, planes: datos.uid === uid ? datos.planes : [], cargando: Boolean(uid) && (datos.uid !== uid || datos.cargando), errorCarga: datos.uid === uid ? datos.error : null, error: (errorOperacion?.uid === uid ? errorOperacion.mensaje : null) ?? (datos.uid === uid ? datos.error : null), guardando: operacion !== null, guardar, reintentar };
}
export type InstallmentPlansController = ReturnType<typeof useInstallmentPlans>;
