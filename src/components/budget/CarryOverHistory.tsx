"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase";
import { fechaInputLocal, formatoMoneda } from "@/lib/budget/utils";
import { obtenerCoberturaPresupuestaria } from "@/lib/budget/budget-periods";
import { descargarBlobCSV } from "@/lib/export/client";
import { generarCSVArrastres, resumirPeriodoArrastre } from "@/lib/reports/carry-over-report";
import type { HistorialArrastres, MetricasArrastre, OpcionesHistorialArrastres } from "@/lib/reports/carry-over-types";
import { DateField } from "@/components/ui/DateField";

const campo = "mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const boton = "min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus-visible:outline-2 focus-visible:outline-purple-600 disabled:opacity-50";
const categorias = { todas: "Todas", comida: "Comida", gas: "Gas" };
const calidad = { reconstruido: "Reconstruido", estimado: "Estimado con límites actuales", no_disponible: "No disponible" };
export function importeArrastre(value: number | null, signo = true) { return value === null ? "No disponible" : `${signo && value > 0 ? "+" : ""}${formatoMoneda.format(value)}`; }

export function CarryOverHistory() {
  const { user, authorized } = useAuth();
  return user && authorized ? <HistorialUsuario key={user.uid} uid={user.uid} /> : null;
}
function HistorialUsuario({ uid }: { uid: string }) {
  const [hoy] = useState(fechaInputLocal);
  const [abierto, setAbierto] = useState(false);
  const [year, setYear] = useState(hoy.slice(0, 4));
  const [mes, setMes] = useState(hoy.slice(5, 7));
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(hoy);
  const [categoria, setCategoria] = useState<OpcionesHistorialArrastres["categoria"]>("todas");
  const [estimaciones, setEstimaciones] = useState(false);
  const [personalizado, setPersonalizado] = useState(false);
  const [reporte, setReporte] = useState<HistorialArrastres | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const control = useRef<{ intento: number; abort: AbortController | null }>({ intento: 0, abort: null });
  useEffect(() => { const actual = control.current; return () => { actual.intento++; actual.abort?.abort(); }; }, []);
  function limpiar() { setReporte(null); setError(null); }
  function preset(y: string, m: string) {
    limpiar(); setYear(y); setMes(m); setPersonalizado(false);
    if (!/^\d{4}$/.test(y)) return;
    const inicio = `${y}-${m || "01"}-01`, fin = obtenerCoberturaPresupuestaria(`${y}-${m || "12"}`, 2)?.fin;
    if (fin) { setDesde(inicio); setHasta(fin < hoy ? fin : hoy); }
  }
  async function cargar(event?: FormEvent) {
    event?.preventDefault();
    control.current.abort?.abort();
    const numero = ++control.current.intento, abort = new AbortController(); control.current.abort = abort;
    setCargando(true); setError(null); setReporte(null);
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) throw new Error("La sesión cambió. Actualiza la pantalla.");
      const token = await user.getIdToken();
      const params = new URLSearchParams({ desde, hasta, categoria, estimaciones: estimaciones ? "1" : "0", zonaHoraria: Intl.DateTimeFormat().resolvedOptions().timeZone });
      const response = await fetch(`/api/reports/carry-over?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: abort.signal });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || "No se pudo consultar el historial.");
      if (!payload || !Array.isArray(payload.periodos) || !payload.opciones || !payload.reconstruidos || !payload.estimados) throw new Error("El servidor no devolvió un reporte válido.");
      if (numero === control.current.intento && auth.currentUser?.uid === uid) setReporte(payload);
    } catch (e) { if (numero === control.current.intento) setError(e instanceof Error ? e.message : "No se pudo consultar el historial."); }
    finally { if (numero === control.current.intento) setCargando(false); }
  }
  function descargar() {
    if (!reporte) return;
    try {
      if (auth.currentUser?.uid !== uid) throw new Error("La sesión cambió. No se ha iniciado la descarga.");
      const csv = generarCSVArrastres(reporte);
      descargarBlobCSV(new Blob([csv], { type: "text/csv;charset=utf-8" }), `arrastres_${reporte.opciones.desde}_${reporte.opciones.hasta}_${reporte.opciones.categoria}.csv`);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo descargar el CSV."); }
  }
  return <section aria-label="Historial de arrastres" className="rounded-3xl border border-purple-200 bg-white p-4 sm:p-5">
    <button type="button" aria-expanded={abierto} aria-controls="historial-arrastres" onClick={() => { setAbierto(!abierto); if (!abierto && !reporte && !cargando) void cargar(); }} className="flex min-h-11 w-full items-center justify-between text-left text-sm font-black text-purple-950">Historial de arrastres <span aria-hidden="true">{abierto ? "−" : "+"}</span></button>
    {abierto && <div id="historial-arrastres" className="mt-4 space-y-4">
      <p className="text-xs leading-5 text-slate-600">Consulta resultados generados y arrastres aplicados por quincena presupuestaria. Los sobrantes positivos no se acumulan como crédito. Este informe es de solo lectura y no cambia saldos, límites ni reservas.</p>
      <form aria-label="Filtros del historial de arrastres" onSubmit={cargar} className="space-y-3 rounded-2xl bg-slate-50 p-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="text-xs font-bold text-slate-700">Año<input type="number" min="100" max={hoy.slice(0, 4)} required value={year} disabled={cargando} onChange={e => preset(e.target.value, mes)} className={campo} /></label>
          <label className="text-xs font-bold text-slate-700">Mes<select value={mes} disabled={cargando} onChange={e => preset(year, e.target.value)} className={campo}><option value="">Todos</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{new Intl.DateTimeFormat("es", { month: "long" }).format(new Date(2000, i, 1, 12))}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Categoría<select value={categoria} disabled={cargando} onChange={e => { limpiar(); setCategoria(e.target.value as OpcionesHistorialArrastres["categoria"]); }} className={campo}>{Object.entries(categorias).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select></label>
          <label className="col-span-2 text-xs font-bold text-slate-700 sm:col-span-1">Desde<DateField required value={desde} max={hoy} disabled={cargando} onChange={v => { limpiar(); setPersonalizado(true); setDesde(v); }} className={campo} /></label>
          <label className="col-span-2 text-xs font-bold text-slate-700 sm:col-span-1">Hasta<DateField required value={hasta} min={desde} max={hoy} disabled={cargando} onChange={v => { limpiar(); setPersonalizado(true); setHasta(v); }} className={campo} /></label>
        </div>
        {personalizado && <p className="text-xs text-slate-600">Intervalo personalizado activo; cambia año/mes para restablecerlo.</p>}
        <label className="flex items-start gap-2 text-xs leading-5 text-slate-700"><input type="checkbox" disabled={cargando} checked={estimaciones} onChange={e => { limpiar(); setEstimaciones(e.target.checked); }} />Estimar períodos sin límites históricos con los límites actuales. Las estimaciones se identifican y no se suman con la reconstrucción documentada.</label>
        <button type="submit" className={boton} disabled={cargando}>{cargando ? "Consultando…" : "Actualizar historial de arrastres"}</button>
      </form>
      {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
      {cargando && <p role="status" className="text-sm text-slate-500">Consultando movimientos y cobertura histórica…</p>}
      {reporte && <><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-600">Intervalo: {reporte.opciones.desde} al {reporte.opciones.hasta} · {categorias[reporte.opciones.categoria]} · Consulta al {reporte.hoy}. Actualiza para reflejar ediciones o restauraciones.</p><button type="button" className={boton} onClick={descargar}>Descargar CSV de arrastres</button></div><CarryOverReportView reporte={reporte} /></>}
    </div>}
  </section>;
}

function Metricas({ datos, titulo }: { datos: MetricasArrastre; titulo: string }) {
  return <section aria-label={titulo} className="rounded-2xl border border-slate-200 p-3"><h3 className="text-sm font-black text-slate-800">{titulo}</h3>
    <p className="my-2 text-xs text-slate-600">{datos.periodos} quincenas con datos en este grupo. Excedentes/déficits y máximos se miden por categoría; conteos y promedio usan el resultado neto de cada quincena. Los saldos de arrastre sucesivos no se suman.</p>
    <dl className="grid gap-3 text-sm sm:grid-cols-3">{([
      ["Excedentes generados", datos.excedentesGenerados], ["Déficits generados", datos.deficitsGenerados], ["Resultado neto generado", datos.netoGenerado],
      ["Promedio neto por quincena", datos.promedio], ["Mayor excedente de categoría", datos.mayorExcedente], ["Mayor déficit de categoría", datos.mayorDeficit], ["Último arrastre reconstruido en el intervalo", datos.ultimoArrastre],
    ] as const).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-600">{label}</dt><dd className={`mt-1 font-black ${value === null || value === 0 ? "text-slate-700" : value > 0 ? "text-emerald-700" : "text-rose-700"}`}>{importeArrastre(value)}</dd></div>)}</dl>
    <p className="mt-3 text-xs text-slate-600">Quincenas netas positivas: {datos.positivos} · negativas: {datos.negativos} · equilibradas: {datos.equilibrados}. Último período disponible: {datos.ultimoPeriodo ?? "No disponible"}.</p>
  </section>;
}
export function CarryOverReportView({ reporte }: { reporte: HistorialArrastres }) {
  const [inverso, setInverso] = useState(true);
  const filas = reporte.periodos.map(p => ({ p, r: resumirPeriodoArrastre(p) }));
  const maximo = Math.max(1, ...filas.flatMap(({ r }) => [r.excedentes ?? 0, -(r.deficits ?? 0)]));
  const width = Math.max(320, filas.length * 64 + 32);
  const orden = inverso ? [...filas].reverse() : filas;
  return <div className="space-y-4">
    <details className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-950" open><summary className="cursor-pointer font-bold">Alcance y limitaciones históricas</summary><ul className="mt-2 list-disc space-y-1 pl-4">{reporte.advertencias.map(a => <li key={a}>{a}</li>)}</ul><p className="mt-2">Límites documentados desde: {reporte.coberturaLimitesDesde ?? "Sin cobertura verificable"}. La generación es presupuesto base menos gasto, antes de absorber arrastres: un margen positivo puede reducir un déficit anterior sin quedar disponible ni transferirse como crédito.</p></details>
    <Metricas datos={reporte.reconstruidos} titulo="Reconstrucción documentada" />
    {reporte.estimados.periodos > 0 && <Metricas datos={reporte.estimados} titulo="Estimación solicitada — límites actuales" />}
    {reporte.periodos.some(p => p.abierto) && <p className="text-xs font-bold text-purple-800">Incluye una quincena abierta: gastos, resultados y métricas todavía pueden cambiar.</p>}
    <figure className="rounded-2xl border border-slate-200 p-3"><figcaption className="mb-2 text-sm font-bold text-slate-800">Excedentes y déficits generados por quincena</figcaption>
      <p className="mb-2 text-xs text-slate-500">Verde y signo +: excedente. Rojo y signo −: déficit. Contorno discontinuo: estimación o período abierto. N/D: no disponible. Los arrastres transferidos se muestran en el detalle.</p>
      <div className="overflow-x-auto"><svg width={width} height={250} role="img" aria-label="Barras positivas y negativas de generación presupuestaria por quincena" className="max-w-none">
        <line x1="0" x2={width} y1="115" y2="115" stroke="#94a3b8" />
        {filas.map(({ p, r }, i) => { const x = 32 + i * 64, positivo = (r.excedentes ?? 0) / maximo * 75, negativo = -(r.deficits ?? 0) / maximo * 75; return <g key={p.id}><title>{`${p.id}: excedentes ${importeArrastre(r.excedentes)}, déficits ${importeArrastre(r.deficits)}, neto ${importeArrastre(r.neto)}. ${calidad[r.calidad]}${p.abierto ? ", abierto" : ""}.`}</title>
          <rect x={x - 16} y={115 - positivo} width="14" height={positivo} fill="#15803d" stroke="#166534" strokeDasharray={r.calidad === "estimado" || p.abierto ? "3 2" : undefined} />
          <rect x={x + 2} y="115" width="14" height={negativo} fill="#be123c" stroke="#881337" strokeDasharray={r.calidad === "estimado" || p.abierto ? "3 2" : undefined} />
          <text x={x} y="215" textAnchor="middle" fontSize="10" fill="#334155">{p.periodo.slice(5)} / Q{p.quincena}</text><text x={x} y="230" textAnchor="middle" fontSize="10" fill="#64748b">{p.periodo.slice(0, 4)}</text>
          <text x={x} y="20" textAnchor="middle" fontSize="9" fill={r.excedentes !== null && r.excedentes > 0 ? "#166534" : "#64748b"}>{r.excedentes === null ? "N/D" : `${r.excedentes > 0 ? "+" : ""}${r.excedentes.toFixed(2)}`}</text><text x={x} y="198" textAnchor="middle" fontSize="9" fill={r.deficits !== null && r.deficits < 0 ? "#9f1239" : "#64748b"}>{r.deficits === null ? "N/D" : r.deficits.toFixed(2)}</text>
        </g>; })}
      </svg></div>
    </figure>
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-black text-slate-800">Detalle por quincena</h3><button type="button" className={boton} onClick={() => setInverso(v => !v)}>{inverso ? "Ver orden cronológico" : "Ver más recientes primero"}</button></div>
    {!orden.length && <p className="text-sm text-slate-600">No hay quincenas históricas en el intervalo seleccionado.</p>}
    {orden.map(({ p, r }) => <details key={p.id} className="rounded-2xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-bold text-slate-800">{p.id} · {p.inicio} al {p.fin} · {p.abierto ? "Abierta provisional" : "Cerrada recalculada"} · <span className={r.neto === null || r.neto === 0 ? "text-slate-600" : r.neto > 0 ? "text-emerald-700" : "text-rose-700"}>Resultado neto: {importeArrastre(r.neto)}</span> · {calidad[r.calidad]}</summary>
      <div className="mt-3 space-y-3">{p.detalles.map(d => <section aria-label={`${p.id} ${categorias[d.categoria]}`} key={d.categoria} className="rounded-xl bg-slate-50 p-3"><h4 className="text-sm font-black text-slate-800">{categorias[d.categoria]} · {calidad[d.calidad]}</h4><p className="my-2 text-xs leading-5 text-slate-600">{d.motivo}</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">{([
          ["Presupuesto original al inicio", d.presupuestoOriginal], ["Presupuesto aplicado al cierre / consulta", d.presupuestoBase], ["Arrastre entrante aplicado", d.arrastreEntrante], ["Presupuesto ajustado por el motor", d.presupuestoAjustado], ["Gasto registrado válido", d.gasto], ["Resultado generado antes de arrastre", d.generado], ["Saldo tras arrastre", d.saldoTrasArrastre], ["Arrastre saliente aplicado", d.arrastreSaliente], ["Disponible del presupuesto (no banco)", d.disponible],
        ] as const).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-600">{label}</dt><dd className={`font-bold ${/resultado|arrastre|disponible/i.test(label) && value !== null && value < 0 ? "text-rose-700" : /resultado|arrastre|disponible/i.test(label) && value !== null && value > 0 ? "text-emerald-700" : "text-slate-700"}`}>{importeArrastre(value, /resultado|arrastre|disponible/i.test(label))}</dd></div>)}</dl>
      </section>)}</div>
    </details>)}
  </div>;
}
