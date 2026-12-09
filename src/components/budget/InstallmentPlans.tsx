"use client";
import { DateField } from "@/components/ui/DateField";

import { crearResumenTarjeta } from "@/lib/budget/credit-cards/summary";
import { aplicarPlanesCuotas } from "@/lib/budget/installments/summary";
import { formatoMoneda } from "@/lib/budget/utils";
import { useState } from "react";
import type { GastoVariable, PagoTarjeta, TarjetaCredito, PagoFijo } from "@/lib/budget/types";
import type { DatosPlanCuotas, AsignacionCuota, CargoPlan } from "@/lib/budget/installments/types";
import { resumirPlan, simularCuotas, totalCuota, validarPlanCuotas, verificarDistribucionPlan } from "@/lib/budget/installments/domain";
import type { InstallmentPlansController, PlanConRevision } from "@/hooks/useInstallmentPlans";

const moneda = (n: number) => formatoMoneda.format(n);
const inputClass = "w-full rounded-xl border border-slate-200 bg-white p-2 text-sm text-slate-900 focus:outline-2 focus:outline-purple-400";
function hoyLocal() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
export function nuevoPlan(tarjetaId: string): DatosPlanCuotas {
  const hoy = hoyLocal();
  return { tarjetaId, descripcion: "", estado: "borrador", origen: "saldo", gastoId: null, principalOriginal: 0, capitalPendienteInicial: 0, fechaInicio: hoy, fechaFotografia: hoy, cuotasTotales: 1, cuotasCompletadasIniciales: 0, cuotasRestantesIniciales: 1, modelo: "sin_intereses", tasaAnual: 0, convencionTasa: "nominal", frecuencia: "mensual", comisionPeriodica: 0, confirmadoEmisor: false, interesesPagadosIniciales: 0, comisionesPagadasIniciales: 0, interesesContabilizadosPendientes: 0, comisionesContabilizadasPendientes: 0, pagosVerificados: [], cuotas: [], asignaciones: [], cargos: [] };
}
interface Props { controller: InstallmentPlansController; tarjetas: TarjetaCredito[]; gastos: GastoVariable[]; pagos: PagoTarjeta[]; pagosFijos: PagoFijo[] }
export function InstallmentPlans({ controller, tarjetas, gastos, pagos, pagosFijos }: Props) {
  const [editando, setEditando] = useState<{ id: string; revision: number; datos: DatosPlanCuotas } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [primerVencimiento, setPrimerVencimiento] = useState(hoyLocal);
  const [asignacion, setAsignacion] = useState<AsignacionCuota>({ pagoId: "", cuota: 1, tipo: "cuota", principal: 0, interes: 0, comision: 0 });
  const [cargo, setCargo] = useState<CargoPlan>({ gastoId: "", tipo: "interes", monto: 0 });
  const datos = editando?.datos;
  const cambiar = <K extends keyof DatosPlanCuotas>(campo: K, value: DatosPlanCuotas[K]) => setEditando(p => p ? { ...p, datos: { ...p.datos, [campo]: value, confirmadoEmisor: campo === "confirmadoEmisor" ? Boolean(value) : false } } : p);
  const abrir = (plan?: PlanConRevision) => {
    if (!plan && !tarjetas.length) return;
    if (plan) { const { id, revision, ...datos } = plan; setEditando({ id, revision, datos }); }
    else setEditando({ id: crypto.randomUUID(), revision: 0, datos: nuevoPlan(tarjetas[0].id) });
    setError(null); setAsignacion({ pagoId: "", cuota: plan?.cuotas[0]?.numero ?? 1, tipo: "cuota", principal: 0, interes: 0, comision: 0 });
  };
  const guardar = async (estado: DatosPlanCuotas["estado"]) => {
    if (!editando || !datos) return;
    try {
      const validado = validarPlanCuotas({ ...datos, estado });
      setError(null);
      if (await controller.guardar(editando.id, editando.revision, validado)) setEditando(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Revisa el plan."); }
  };
  const numero = (campo: keyof DatosPlanCuotas, etiqueta: string, entero = false) => <label className="text-sm text-slate-700">{etiqueta}<input className={inputClass} type="number" min="0" step={entero ? "1" : "0.01"} value={Number(datos?.[campo])} onChange={e => cambiar(campo, Number(e.target.value))} /></label>;
  const confirmarDistribucion = (pagoId: string, asignar = false) => {
    const pago = pagos.find(p => p.id === pagoId && p.tarjetaId === datos?.tarjetaId);
    if (!pago || !datos) return;
    setEditando(p => p ? { ...p, datos: { ...p.datos, confirmadoEmisor: false,
      asignaciones: asignar ? [...p.datos.asignaciones, asignacion] : p.datos.asignaciones,
      pagosVerificados: [...p.datos.pagosVerificados.filter(v => v.pagoId !== pago.id), { pagoId: pago.id, monto: pago.monto, fecha: pago.fecha }] } } : p);
  };
  const reservaPara = (estado?: DatosPlanCuotas["estado"]) => {
    if (!datos || !editando) return null;
    if (estado) { try { validarPlanCuotas({ ...datos, estado }); } catch { return null; } }
    const card = tarjetas.find(t => t.id === datos.tarjetaId);
    if (!card) return null;
    const base = crearResumenTarjeta(card, gastos, pagosFijos, pagos, new Date());
    const planes = estado ? [...controller.planes.filter(p => p.id !== editando.id), { ...datos, id: editando.id, estado }] : controller.planes;
    const resumen = aplicarPlanesCuotas(base, planes, gastos, pagos, new Date());
    return resumen.financiacion?.error ? null : resumen.montoReservarCuenta;
  };
  const referencias = gastos.filter(g => g.metodoPago === "tarjeta_credito" && g.tarjetaId === datos?.tarjetaId && g.estadoTarjeta !== "pendiente");
  return <section className="mt-6 rounded-3xl border border-purple-400/20 bg-white p-4 sm:p-6" aria-label="Planes de cuotas">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold text-slate-900">Planes de cuotas</h2><button className="rounded-xl bg-purple-600 px-4 py-2 text-white disabled:opacity-50" disabled={!tarjetas.length || controller.cargando || controller.guardando} onClick={() => abrir()}>Crear plan</button></div>
    <p className="my-3 text-sm text-slate-500">El principal ya pertenece al saldo oficial. Asociar un plan no crea deuda ni retira dinero. Las cuotas confirmadas se preparan cinco días antes de vencer.</p>
    {controller.cargando && <p role="status">Cargando planes…</p>}
    {(controller.error || error) && <p role="alert" className="my-3 text-rose-700">{error || controller.error} <button className="underline" onClick={controller.reintentar}>Actualizar planes</button></p>}
    <div className="space-y-3">{controller.planes.map(p => {
      const r = resumirPlan(p, pagos, gastos);
      let distribucion: string | null = null;
      try { verificarDistribucionPlan(p, pagos, gastos); } catch (e) { distribucion = e instanceof Error ? e.message : "Distribución pendiente de conciliar."; }
      return <details key={p.id} className="rounded-2xl border border-slate-200 p-4">
        <summary className="cursor-pointer text-slate-900">{p.descripcion} · {tarjetas.find(t => t.id === p.tarjetaId)?.nombre} · {p.estado === "borrador" ? "Borrador / simulación" : p.estado === "cancelado" ? "Cancelado" : r.capitalPendiente === 0 && r.cuotasRestantes === 0 ? "Liquidado" : "Activo"}</summary>
        {distribucion && <p role="alert" className="my-3 text-sm text-rose-700">{distribucion}</p>}
        <dl className="my-3 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
          <div><dt>Principal original</dt><dd>{moneda(p.principalOriginal)}</dd></div><div><dt>Principal pendiente del plan</dt><dd>{moneda(r.capitalPendiente)}</dd></div>
          <div><dt>Cuotas completadas / restantes</dt><dd>{r.cuotasCompletadas} / {r.cuotasRestantes}</dd></div>
          <div><dt>Próxima cuota / finalización prevista</dt><dd>{r.proxima ? `${r.proxima.fecha}: ${moneda(r.proxima.restante)}` : "Sin cuotas pendientes"} · {r.fin ?? "Finalizado"}</dd></div>
          <div><dt>Coste total estimado según calendario</dt><dd>{moneda(r.costoEstimadoTotal)}</dd></div>
          <div><dt>Intereses / comisiones realmente contabilizados</dt><dd>{moneda(r.interesesReales)} / {moneda(r.comisionesReales)}</dd></div>
          <div><dt>Fotografía inicial confirmada</dt><dd>{p.fechaFotografia}; {p.cuotasCompletadasIniciales} cuotas previas. No genera pagos históricos.</dd></div>
        </dl>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm text-slate-700"><caption className="sr-only">Calendario de {p.descripcion}</caption><thead><tr>{["Cuota", "Vence", "Principal", "Interés", "Comisión", "Pendiente"].map(v => <th key={v} className="p-2">{v}</th>)}</tr></thead><tbody>{r.cuotas.map(c => <tr key={c.numero}><td className="p-2">{c.numero}</td><td>{c.fecha}</td><td>{moneda(c.principal)}</td><td>{moneda(c.interes)}</td><td>{moneda(c.comision)}</td><td>{moneda(c.restante)}</td></tr>)}</tbody></table></div>
        <p className="my-2 text-xs text-slate-500">{p.estado !== "borrador" && p.confirmadoEmisor ? "Calendario confirmado por el emisor; los costes futuros no son cargos contabilizados." : "Simulación sin efectos en balances, reservas ni proyecciones oficiales."} Las asignaciones solo amortizan cuando el pago está contabilizado por la tarjeta; el retiro bancario es independiente.</p>
        <button className="rounded-xl border border-purple-400/30 px-4 py-2 text-purple-700" onClick={() => abrir(p)}>Editar, asignar pago o liquidar</button>
      </details>;
    })}</div>
    {datos && editando && <form className="mt-5 space-y-4 border-t border-slate-200 pt-5" aria-label="Editar plan de cuotas" onSubmit={e => { e.preventDefault(); void guardar("activo"); }}>
      <h3 className="text-lg text-slate-900">{editando.revision ? "Corregir plan" : "Nuevo plan"}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-700">Tarjeta<select className={inputClass} value={datos.tarjetaId} disabled={editando.revision > 0} onChange={e => { cambiar("tarjetaId", e.target.value); cambiar("gastoId", null); cambiar("origen", "saldo"); }}>{tarjetas.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
        <label className="text-sm text-slate-700">Descripción<input className={inputClass} maxLength={200} value={datos.descripcion} onChange={e => cambiar("descripcion", e.target.value)} /></label>
        <label className="text-sm text-slate-700">Principal incluido en<select className={inputClass} value={datos.gastoId ?? ""} onChange={e => { cambiar("gastoId", e.target.value || null); cambiar("origen", e.target.value ? "compra" : "saldo"); }}><option value="">Saldo existente confirmado</option>{referencias.map(g => <option key={g.id} value={g.id}>{g.concepto} · {moneda(g.monto)}</option>)}</select></label>
        {numero("principalOriginal", "Principal original de la porción financiada")}{numero("capitalPendienteInicial", "Capital pendiente en la fotografía inicial")}
        <label className="text-sm text-slate-700">Inicio del plan<DateField className={inputClass} value={datos.fechaInicio} onChange={e => cambiar("fechaInicio", e)} /></label>
        <label className="text-sm text-slate-700">Fecha de fotografía inicial<DateField className={inputClass} value={datos.fechaFotografia} onChange={e => cambiar("fechaFotografia", e)} /></label>
        {numero("cuotasTotales", "Cuotas totales", true)}{numero("cuotasCompletadasIniciales", "Cuotas completadas antes de la fotografía", true)}{numero("cuotasRestantesIniciales", "Cuotas restantes en la fotografía", true)}
        {numero("interesesPagadosIniciales", "Intereses históricos pagados")}{numero("comisionesPagadasIniciales", "Comisiones históricas pagadas")}{numero("interesesContabilizadosPendientes", "Intereses ya contabilizados pendientes en fotografía")}{numero("comisionesContabilizadasPendientes", "Comisiones ya contabilizadas pendientes en fotografía")}
        <label className="text-sm text-slate-700">Modelo<select className={inputClass} value={datos.modelo} onChange={e => cambiar("modelo", e.target.value as DatosPlanCuotas["modelo"])}><option value="sin_intereses">Sin intereses</option><option value="amortizado">Amortización con tasa anual</option><option value="cargo_fijo">Comisión periódica fija</option><option value="personalizado">Calendario del emisor</option></select></label>
        <label className="text-sm text-slate-700">Frecuencia<select className={inputClass} value={datos.frecuencia} onChange={e => cambiar("frecuencia", e.target.value as DatosPlanCuotas["frecuencia"])}><option value="mensual">Mensual</option><option value="quincenal">Cada 15 días (24 períodos/año para simulación)</option><option value="semanal">Semanal</option><option value="personalizada">Fechas del emisor</option></select></label>
        {numero("tasaAnual", "Tasa anual (%) para estimación")}{numero("comisionPeriodica", "Comisión por cuota para estimación")}
        <label className="text-sm text-slate-700">Convención de tasa<select className={inputClass} value={datos.convencionTasa} onChange={e => cambiar("convencionTasa", e.target.value as DatosPlanCuotas["convencionTasa"])}><option value="nominal">Nominal anual / períodos</option><option value="efectiva">Efectiva anual</option></select></label>
        <label className="text-sm text-slate-700">Primer vencimiento<DateField className={inputClass} value={primerVencimiento} onChange={e => setPrimerVencimiento(e)} /></label>
      </div>
      <p className="text-sm text-slate-500">La fotografía confirma capital ya incluido en el saldo oficial; no reconstruye pagos anteriores. Los importes iniciales excluyen las asignaciones y cargos vinculados aquí, incluso si son de la misma fecha. Los cambios de fotografía o calendario requieren volver a confirmar los datos del emisor.</p>
      <button type="button" className="rounded-xl border border-purple-400/30 px-3 py-2 text-purple-700" onClick={() => { try { cambiar("cuotas", simularCuotas(datos, primerVencimiento)); setError(null); } catch (e) { setError(e instanceof Error ? e.message : "Revisa la simulación."); } }}>Simular calendario</button>
      <button type="button" className="ml-3 rounded-xl border border-slate-300 px-3 py-2 text-slate-900" onClick={() => cambiar("cuotas", Array.from({ length: Math.min(600, datos.cuotasRestantesIniciales) }, (_, i) => ({ numero: datos.cuotasCompletadasIniciales + i + 1, fecha: primerVencimiento, principal: 0, interes: 0, comision: 0 })))}>Introducir calendario del emisor</button>
      <div className="space-y-3">{datos.cuotas.map((c, i) => <fieldset key={i} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-4"><legend className="text-sm text-slate-700">Cuota {c.numero} · total {moneda(totalCuota(c))}</legend>{(["fecha", "principal", "interes", "comision"] as const).map(k => <label key={k} className="text-xs text-slate-700">{({ fecha: "Vencimiento", principal: "Principal", interes: "Interés", comision: "Comisión" })[k]}{k === "fecha" ? <DateField className={inputClass} value={c.fecha} onChange={fecha => cambiar("cuotas", datos.cuotas.map((v, index) => index === i ? { ...v, fecha } : v))} /> : <input className={inputClass} type="number" min="0" step="0.01" value={c[k]} onChange={e => cambiar("cuotas", datos.cuotas.map((v, index) => index === i ? { ...v, [k]: Number(e.target.value) } : v))} />}</label>)}</fieldset>)}</div>
      <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-slate-900">Asignaciones explícitas de pagos, anticipos y liquidación</summary>
        <p className="my-2 text-sm text-slate-500">Registra primero el pago real en Movimientos y vincula los cargos reales de intereses/comisiones antes de asignarles un pago. Introduce únicamente la distribución confirmada por el emisor. Un anticipo parcial se asigna a la cuota indicada; corrige su calendario si el emisor lo cambia. Liquidación completa exige el capital restante y costes/ajustes confirmados; no supone condonación ni un retiro nuevo.</p>
        <select aria-label="Pago para asignar" className={inputClass} value={asignacion.pagoId} onChange={e => setAsignacion({ ...asignacion, pagoId: e.target.value })}><option value="">Seleccionar pago contabilizado</option>{pagos.filter(p => p.tarjetaId === datos.tarjetaId && p.estadoTarjeta !== "pendiente").map(p => <option value={p.id} key={p.id}>{p.fecha.slice(0, 10)} · {p.concepto} · {moneda(p.monto)} · {p.origenFondos === "cuenta_externa" ? "Externo" : "Cuenta de gastos"}</option>)}</select>
        <div className="my-2 grid gap-2 sm:grid-cols-2"><label className="text-sm text-slate-700">Operación<select className={inputClass} value={asignacion.tipo} onChange={e => setAsignacion({ ...asignacion, tipo: e.target.value as AsignacionCuota["tipo"], cuota: e.target.value === "liquidacion" ? 0 : datos.cuotas[0]?.numero ?? 1 })}><option value="cuota">Pago de cuota</option><option value="anticipado">Anticipo parcial confirmado</option><option value="liquidacion">Liquidación completa confirmada</option></select></label><label className="text-sm text-slate-700">Cuota asignada<select className={inputClass} disabled={asignacion.tipo === "liquidacion"} value={asignacion.cuota} onChange={e => setAsignacion({ ...asignacion, cuota: Number(e.target.value) })}>{asignacion.tipo === "liquidacion" ? <option value={0}>Todo el capital restante</option> : datos.cuotas.map(c => <option key={c.numero} value={c.numero}>{c.numero}</option>)}</select></label>{(["principal", "interes", "comision"] as const).map(k => <label className="text-sm text-slate-700" key={k}>{({ principal: "Capital aplicado", interes: "Interés pagado", comision: "Comisión pagada" })[k]}<input className={inputClass} type="number" min="0" step="0.01" value={asignacion[k]} onChange={e => setAsignacion({ ...asignacion, [k]: Number(e.target.value) })} /></label>)}</div>
        <button className="rounded-xl border border-purple-400/30 px-3 py-2 text-purple-700" type="button" onClick={() => confirmarDistribucion(asignacion.pagoId, true)}>Añadir asignación confirmada</button>
        <p className="my-2 text-sm text-slate-500">Confirma también los pagos sin aplicación a este plan o incluidos en su fotografía. Los importes sin asignación no se consideran automáticamente deuda ordinaria; todos los planes afectados requieren confirmación.</p>
        <button className="rounded-xl border border-purple-300 px-3 py-2 text-purple-700" type="button" onClick={() => confirmarDistribucion(asignacion.pagoId)}>Confirmar distribución sin nueva asignación</button>
        {datos.pagosVerificados.map(v => <p key={v.pagoId} className="my-2 text-xs text-slate-500">Distribución confirmada: {pagos.find(p => p.id === v.pagoId)?.concepto ?? "Pago no disponible"}, {moneda(v.monto)}, {v.fecha.slice(0, 10)}. <button className="underline" type="button" onClick={() => cambiar("pagosVerificados", datos.pagosVerificados.filter(p => p.pagoId !== v.pagoId))}>Quitar confirmación</button></p>)}
        {datos.asignaciones.map((a, i) => <p className="my-2 text-sm text-slate-700" key={i}>{pagos.find(p => p.id === a.pagoId)?.concepto ?? "Pago no disponible: conciliar"} · {a.tipo} · cuota {a.cuota || "Liquidación"} · capital {moneda(a.principal)}, interés {moneda(a.interes)}, comisión {moneda(a.comision)} <button type="button" className="underline" onClick={() => cambiar("asignaciones", datos.asignaciones.filter((_, index) => i !== index))}>Quitar asignación</button></p>)}
      </details>
      <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-slate-900">Vincular intereses y comisiones realmente contabilizados</summary><p className="my-2 text-sm text-slate-500">Registra el cargo una sola vez como gasto de tarjeta y vincúlalo aquí. Vincularlo no aumenta la deuda. No vincules costes incluidos en la fotografía inicial.</p>
        <select aria-label="Cargo contabilizado" className={inputClass} value={cargo.gastoId} onChange={e => setCargo({ ...cargo, gastoId: e.target.value })}><option value="">Seleccionar cargo existente</option>{referencias.map(g => <option key={g.id} value={g.id}>{g.concepto} · {moneda(g.monto)}</option>)}</select>
        <label className="text-sm text-slate-700">Tipo<select className={inputClass} value={cargo.tipo} onChange={e => setCargo({ ...cargo, tipo: e.target.value as CargoPlan["tipo"] })}><option value="interes">Interés</option><option value="comision">Comisión</option></select></label>
        <label className="text-sm text-slate-700">Importe contabilizado<input className={inputClass} type="number" min="0" step="0.01" value={cargo.monto} onChange={e => setCargo({ ...cargo, monto: Number(e.target.value) })} /></label>
        <button className="my-2 rounded-xl border border-purple-400/30 px-3 py-2 text-purple-700" type="button" onClick={() => cambiar("cargos", [...datos.cargos, cargo])}>Vincular cargo</button>
        {datos.cargos.map((c, i) => <p className="my-2 text-sm text-slate-700" key={i}>{gastos.find(g => g.id === c.gastoId)?.concepto ?? "Cargo no disponible: conciliar"} · {c.tipo} {moneda(c.monto)} <button type="button" className="underline" onClick={() => cambiar("cargos", datos.cargos.filter((_, n) => n !== i))}>Quitar vínculo</button></p>)}
      </details>
      <label className="flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" checked={datos.confirmadoEmisor} onChange={e => cambiar("confirmadoEmisor", e.target.checked)} />Confirmo con información del emisor el capital, la fotografía inicial, los costes y el calendario, incluidas las asignaciones y los ajustes de liquidación. No estoy creando pagos históricos.</label>
      <p className="rounded-xl bg-purple-50 p-3 text-sm text-purple-900">Reserva bancaria actual de esta tarjeta: {reservaPara() === null ? "Requiere conciliación" : moneda(reservaPara()!)}. Con este plan activo: {reservaPara("activo") === null ? "Requiere datos completos y conciliados" : moneda(reservaPara("activo")!)}. Si cancelas esta asociación: {reservaPara("cancelado") === null ? "Requiere conciliación" : moneda(reservaPara("cancelado")!)}. Son reservas; no retiros bancarios.</p>
      <div className="flex flex-wrap gap-3"><button className="rounded-xl bg-purple-600 px-4 py-2 text-white disabled:opacity-50" disabled={controller.guardando} type="submit">Guardar plan activo</button>{!datos.asignaciones.length && !datos.cargos.length && <button className="rounded-xl border border-slate-300 px-4 py-2 text-slate-900" type="button" disabled={controller.guardando} onClick={() => void guardar("borrador")}>Guardar borrador</button>}<button className="rounded-xl border border-slate-300 px-4 py-2 text-slate-900" type="button" disabled={controller.guardando} onClick={() => setEditando(null)}>Cerrar sin guardar</button>
      {editando.revision > 0 && <button className="rounded-xl border border-rose-300/30 px-4 py-2 text-rose-700" type="button" disabled={controller.guardando} onClick={() => { if (window.confirm("Cancelar la asociación conserva las compras, los cargos y los pagos. El capital pendiente vuelve a la obligación ordinaria y puede aumentar su reserva actual. ¿Confirmas que esta asociación era incorrecta?")) void guardar("cancelado"); }}>Cancelar asociación incorrecta</button>}</div>
    </form>}
  </section>;
}
