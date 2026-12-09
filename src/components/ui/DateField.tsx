"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { diasCalendario, desplazarMes, etiquetaFechaCalendario, fechaLocalCalendario, fechaPermitida, fechaTeclado, fechaValida, limitarFecha, posicionCalendario } from "@/lib/calendar-date";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange" | "children" | "min" | "max"> & { min?: string; max?: string; value: string; onChange: (value: string) => void };
const meses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const foco = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600";

/** Calendar dates stay strings. Native entry/constraints and the existing financial handlers remain authoritative. */
export function DateField({ value, onChange, className = "", disabled, readOnly, min, max, ...props }: Props) {
  const uid = useId();
  const input = useRef<HTMLInputElement>(null), trigger = useRef<HTMLButtonElement>(null), dialog = useRef<HTMLDialogElement>(null);
  const [vista, setVista] = useState<{ activa: string; hoy: string } | null>(null);
  const [yearText, setYearText] = useState("");
  const abrir = () => {
    if (disabled || readOnly) return;
    const hoy = fechaLocalCalendario(new Date());
    const activa = limitarFecha(fechaValida(value) ? value : hoy, min, max);
    setVista({ activa, hoy }); setYearText(activa.slice(0, 4));
  };
  const cerrar = () => { dialog.current?.close(); setVista(null); trigger.current?.focus({ preventScroll: true }); };
  const mover = (fecha: string) => {
    const activa = limitarFecha(fecha, min, max);
    if (!fechaValida(activa)) return;
    setVista(v => v ? { ...v, activa } : v); setYearText(activa.slice(0, 4));
  };
  const elegir = (fecha: string) => {
    if (disabled || readOnly || !fechaPermitida(fecha, min, max)) return;
    onChange(fecha); cerrar();
  };
  const abierta = vista !== null;
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!abierta || !element) return;
    if (!element.open) element.showModal();
    const posicionar = () => {
      const anchor = input.current?.getBoundingClientRect(); if (!anchor) return;
      const vp = window.visualViewport;
      element.style.width = `${Math.min(344, (vp?.width ?? window.innerWidth) - 24)}px`;
      const position = posicionCalendario(anchor, { left: vp?.offsetLeft ?? 0, top: vp?.offsetTop ?? 0, width: vp?.width ?? window.innerWidth, height: vp?.height ?? window.innerHeight }, element.scrollHeight);
      Object.assign(element.style, { width: `${position.width}px`, maxHeight: `${position.maxHeight}px`, left: `${position.left}px`, top: `${position.top}px` });
    };
    posicionar();
    const day = element.querySelector<HTMLButtonElement>("[data-active-day=true]:not(:disabled)");
    (day ?? element.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true });
    window.addEventListener("resize", posicionar); window.addEventListener("scroll", posicionar, true);
    window.visualViewport?.addEventListener("resize", posicionar);
    window.visualViewport?.addEventListener("scroll", posicionar);
    return () => { window.removeEventListener("resize", posicionar); window.removeEventListener("scroll", posicionar, true); window.visualViewport?.removeEventListener("resize", posicionar); window.visualViewport?.removeEventListener("scroll", posicionar); };
  }, [abierta, vista?.activa]);
  useEffect(() => {
    if (!abierta) return;
    const element = dialog.current;
    return () => { if (element?.open) element.close(); };
  }, [abierta]);
  const year = Number(vista?.activa.slice(0, 4)), month = Number(vista?.activa.slice(5, 7));
  const dias = vista ? diasCalendario(vista.activa) : [];
  const aplicarYear = () => {
    if (Number(yearText) === year) return;
    const destino = `${yearText.padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
    if (fechaValida(destino)) mover(destino); else setYearText(String(year));
  };
  return <span className="relative flex w-full min-w-0 items-center">
    <input {...props} ref={input} type="date" value={value} onChange={e => onChange(e.currentTarget.value)} disabled={disabled} readOnly={readOnly} min={min} max={max}
      data-shared-date="true" className={`${className} min-w-0 pr-12`} onKeyDown={e => {
        props.onKeyDown?.(e);
        if (!e.defaultPrevented && e.altKey && e.key === "ArrowDown") { e.preventDefault(); abrir(); }
      }} />
    <button ref={trigger} type="button" aria-label="Abrir calendario" title="Abrir calendario (Alt + flecha abajo)" aria-haspopup="dialog" aria-expanded={abierta} aria-controls={abierta ? `${uid}-calendar` : undefined}
      disabled={disabled || readOnly} onClick={abrir} className={`absolute right-1.5 inline-flex h-10 w-10 items-center justify-center rounded-xl text-purple-600 transition hover:bg-purple-100 disabled:opacity-40 ${foco}`}>
      <CalendarDays aria-hidden="true" className="h-5 w-5" />
    </button>
    {abierta && vista && createPortal(<dialog ref={dialog} id={`${uid}-calendar`} aria-modal="true" aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-help`}
      className="shared-calendar fixed m-0 overflow-y-auto rounded-2xl border border-purple-100 bg-white p-3 text-slate-900 shadow-2xl backdrop:bg-slate-950/15"
      style={{ inset: "auto", width: 344 }} onCancel={e => { e.preventDefault(); e.stopPropagation(); cerrar(); }}
      onKeyDown={e => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
        if (e.key === "Tab") {
          const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled])")).filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0);
          const index = controls.findIndex(el => el === document.activeElement);
          const next = index < 0 ? (e.shiftKey ? controls.length - 1 : 0) : (index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length;
          e.preventDefault(); e.stopPropagation(); controls[next]?.focus({ preventScroll: true });
        }
      }}
      onClick={e => { if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) cerrar(); } }}>
      <div className="mb-2 flex items-center justify-between"><h2 id={`${uid}-title`} className="text-sm font-bold text-purple-950">Seleccionar fecha</h2><button type="button" aria-label="Cerrar calendario" onClick={cerrar} className={`flex h-9 w-9 items-center justify-center rounded-xl hover:bg-purple-50 ${foco}`}><X className="h-4 w-4" aria-hidden="true" /></button></div>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" aria-label="Mes anterior" onClick={() => mover(desplazarMes(vista.activa, -1))} disabled={!fechaPermitida(desplazarMes(`${vista.activa.slice(0, 7)}-01`, -1), undefined, max) || (fechaValida(min) && desplazarMes(`${vista.activa.slice(0, 7)}-01`, -1).slice(0, 7) < min.slice(0, 7))} className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-purple-50 disabled:opacity-30 ${foco}`}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
        <label className="min-w-0 flex-1"><span className="sr-only">Mes</span><select aria-label="Mes" value={month} onChange={e => mover(desplazarMes(vista.activa, Number(e.target.value) - month))} className={`h-10 w-full rounded-lg bg-purple-50 px-1 text-sm font-semibold text-purple-950 ${foco}`}>{meses.map((mes, i) => <option key={mes} value={i + 1}>{mes}</option>)}</select></label>
        <label className="w-20 shrink-0"><span className="sr-only">Año</span><input aria-label="Año" type="number" min="100" max="9999" value={yearText} onChange={e => setYearText(e.currentTarget.value)} onBlur={aplicarYear} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); aplicarYear(); } }} className={`h-10 w-full rounded-lg border border-purple-100 bg-white px-2 text-sm font-semibold ${foco}`} /></label>
        <button type="button" aria-label="Mes siguiente" onClick={() => mover(desplazarMes(vista.activa, 1))} disabled={!fechaValida(desplazarMes(vista.activa, 1)) || (fechaValida(max) && desplazarMes(`${vista.activa.slice(0, 7)}-01`, 1) > max)} className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-purple-50 disabled:opacity-30 ${foco}`}><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{meses[month - 1]} de {year}</p>
      <table role="grid" aria-label={`${meses[month - 1]} de ${year}`} className="w-full table-fixed border-separate border-spacing-0">
        <thead><tr>{["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map(d => <th scope="col" key={d} className="h-7 text-center text-xs font-semibold text-slate-500"><abbr title={d} className="no-underline">{d.slice(0, 2)}</abbr></th>)}</tr></thead>
        <tbody>{Array.from({ length: 6 }, (_, row) => <tr key={row}>{dias.slice(row * 7, row * 7 + 7).map(d => <td key={d} role="gridcell" aria-selected={d === value} className="px-px py-0.5 text-center"><button type="button" aria-label={etiquetaFechaCalendario(d)} aria-current={d === vista.hoy ? "date" : undefined} data-active-day={d === vista.activa} tabIndex={d === vista.activa ? 0 : -1} disabled={disabled || readOnly || !fechaPermitida(d, min, max)}
          className={`relative flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold transition disabled:opacity-25 ${d === value ? "bg-purple-600 text-white" : d === vista.hoy ? "bg-purple-50 text-purple-800 ring-1 ring-inset ring-purple-400" : d.slice(0, 7) !== vista.activa.slice(0, 7) ? "text-slate-400 hover:bg-purple-50" : "text-slate-800 hover:bg-purple-100"} ${foco}`}
          onClick={() => elegir(d)} onKeyDown={e => { const destino = fechaTeclado(d, e.key, e.shiftKey); if (destino) { e.preventDefault(); e.stopPropagation(); mover(destino); } }}>{Number(d.slice(-2))}{d === vista.hoy && <span aria-hidden="true" className={`absolute bottom-1 h-1 w-1 rounded-full ${d === value ? "bg-white" : "bg-purple-600"}`} />}</button></td>)}</tr>)}</tbody>
      </table>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-purple-100 pt-3"><button type="button" disabled={disabled || readOnly || !fechaPermitida(vista.hoy, min, max)} onClick={() => elegir(vista.hoy)} className={`min-h-11 rounded-xl bg-purple-50 px-4 text-sm font-bold text-purple-700 disabled:opacity-30 ${foco}`}>Hoy</button>{!props.required && <button type="button" disabled={disabled || readOnly} onClick={() => { onChange(""); cerrar(); }} className={`min-h-11 rounded-xl px-3 text-sm text-slate-600 hover:bg-slate-100 ${foco}`}>Borrar fecha</button>}</div>
      <p id={`${uid}-help`} className="mt-2 text-xs leading-5 text-slate-500">Flechas: día o semana. Inicio/Fin: semana. RePág/AvPág: mes; con Mayús: año. Escape: cerrar. También puedes escribir la fecha directamente.</p>
    </dialog>, document.body)}
  </span>;
}
