export type ModeloCuotas = "sin_intereses" | "amortizado" | "cargo_fijo" | "personalizado";
export interface ImporteCuota { principal: number; interes: number; comision: number }
export interface CuotaPlan extends ImporteCuota { numero: number; fecha: string }
export interface AsignacionCuota extends ImporteCuota {
  pagoId: string;
  /** 0 identifies a confirmed full payoff; other numbers are explicit issuer allocations. */
  cuota: number;
  tipo: "cuota" | "anticipado" | "liquidacion";
}
export interface CargoPlan { gastoId: string; tipo: "interes" | "comision"; monto: number }
export interface DatosPlanCuotas {
  tarjetaId: string; descripcion: string; estado: "borrador" | "activo" | "cancelado";
  origen: "compra" | "saldo"; gastoId: string | null;
  principalOriginal: number; capitalPendienteInicial: number;
  fechaInicio: string; fechaFotografia: string;
  cuotasTotales: number; cuotasCompletadasIniciales: number;
  cuotasRestantesIniciales: number;
  modelo: ModeloCuotas; tasaAnual: number; convencionTasa: "nominal" | "efectiva";
  frecuencia: "mensual" | "quincenal" | "semanal" | "personalizada";
  comisionPeriodica: number;
  confirmadoEmisor: boolean;
  interesesPagadosIniciales: number; comisionesPagadasIniciales: number;
  interesesContabilizadosPendientes: number; comisionesContabilizadasPendientes: number;
  pagosVerificados: { pagoId: string; monto: number; fecha: string }[];
  cuotas: CuotaPlan[]; asignaciones: AsignacionCuota[]; cargos: CargoPlan[];
}
export interface PlanCuotas extends DatosPlanCuotas { id: string }
