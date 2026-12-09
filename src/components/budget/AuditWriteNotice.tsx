"use client";
import { useEffect, useState } from "react";
import { AUDIT_WRITE_REJECTED_EVENT } from "@/lib/history/contract-version";

/** Never reload an open financial form automatically or downgrade to unaudited writes. */
export function AuditWriteNotice() {
  const [rejected, setRejected] = useState(false);
  useEffect(() => {
    const show = () => setRejected(true);
    window.addEventListener(AUDIT_WRITE_REJECTED_EVENT, show);
    return () => window.removeEventListener(AUDIT_WRITE_REJECTED_EVENT, show);
  }, []);
  if (!rejected) return null;
  return <aside role="alert" className="fixed inset-x-4 bottom-4 z-[100] rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-lg">
    <p>No se pudo autorizar el guardado. Puede haber una versión nueva de la aplicación o un cambio de permisos. Revisa tus datos antes de recargar: los cambios del formulario sin guardar se perderán.</p>
    <button type="button" className="mt-2 font-bold underline" onClick={() => window.location.reload()}>Actualizar aplicación</button>
  </aside>;
}
