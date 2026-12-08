/*
 * Nombre: Tipos del dominio del presupuesto
 * Ruta: src/lib/budget/types.ts
 * Autor: Felix Echavarria
 * Fecha: 2026-08-02
 *
 * Descripción:
 * Define las estructuras y valores permitidos para ingresos,
 * gastos, tarjetas, compromisos y ciclos del presupuesto.
 * TypeScript utiliza estos tipos para detectar datos incompletos
 * o valores inválidos antes de ejecutar la aplicación.
 *
 * El control principal de ingresos usa ciclos de pago de 14 días.
 * `Quincena` se conserva porque algunas partes de la interfaz
 * todavía agrupan los datos en dos periodos presupuestarios.
 */

export type CategoriaVariable =
  | "comida"
  | "gas";

export type CategoriaPago =
  | CategoriaVariable
  | "general";

export type TipoMovimiento =
  | "gasto"
  | "pago";

/**
 * Define las secciones principales disponibles en la navegación.
 *
 * ViewTabs utiliza estos valores para cambiar el contenido visible
 * sin salir de la página principal del presupuesto.
 */
export type Vista =
  | "fijos"
  | "movimientos"
  | "tarjetas";

/**
 * Tipo legado para la interfaz actual.
 * No debe utilizarse para modelar ingresos cada 14 días.
 */
export type Quincena =
  | 1
  | 2;

export type PeriodicidadPagoFijo =
  | "mensual"
  | "quincenal";

export type MetodoPagoFijo =
  | "debito_automatico"
  | "transferencia"
  | "tarjeta"
  | "efectivo"
  | "otro";

export type MetodoPagoMovimiento =
  | "efectivo"
  | "debito"
  | "cuenta_bancaria"
  | "tarjeta_credito";

/**
 * 2B.2A
 *
 * Estado real de una transacción que afecta una tarjeta.
 *
 * pendiente:
 * La institución todavía no ha contabilizado definitivamente
 * el cargo o pago.
 *
 * contabilizada:
 * La transacción ya forma parte del saldo oficial de la tarjeta.
 */
export type EstadoTransaccionTarjeta =
  | "pendiente"
  | "contabilizada";

export type PrioridadPago =
  | 1
  | 2
  | 3
  | 4;

export type FuenteIngreso =
  | "salario"
  | "bono"
  | "horas_extra"
  | "reembolso"
  | "otro";

export type EstadoIngreso =
  | "proyectado"
  | "recibido"
  | "cancelado";

export type FrecuenciaIngreso =
  | "semanal"
  | "cada_2_semanas"
  | "dos_veces_mes"
  | "mensual"
  | "variable";

export type EstadoCicloPago =
  | "proyectado"
  | "abierto"
  | "cerrado"
  | "cancelado";

export type EstrategiaPagoTarjeta =
  | "saldo_completo"
  | "pago_objetivo"
  | "pago_minimo";

export type EstadoObligacion =
  | "pendiente"
  | "parcial"
  | "pagada"
  | "vencida";

export type TipoObligacionFlujo =
  | "gasto_fijo"
  | "tarjeta"
  | "variable_esencial"
  | "opcional";

export interface LimiteCategoria {
  mensual: number;

  /**
   * Campo utilizado por la interfaz actual.
   */
  quincenal: number;

  /**
   * Reemplazará gradualmente a `quincenal`.
   * Representa el límite por ciclo real de pago.
   */
  porCicloPago?: number;
}

export type LimitesVariables =
  Record<
    CategoriaVariable,
    LimiteCategoria
  >;

/**
 * Regla recurrente con la que se proyectan los pagos.
 *
 * Para el caso actual:
 * frecuencia = "cada_2_semanas"
 * intervaloDias = 14
 * fechaAncla = una fecha real conocida de pago.
 */
export interface ConfiguracionIngreso {
  id: string;
  descripcion: string;

  montoEstimado: number;
  fuente: FuenteIngreso;

  frecuencia:
  FrecuenciaIngreso;

  fechaAncla: string;
  intervaloDias:
  number | null;

  activa: boolean;
  notas: string;
}

export interface NuevaConfiguracionIngreso {
  descripcion: string;

  montoEstimado: number;
  fuente: FuenteIngreso;

  frecuencia:
  FrecuenciaIngreso;

  fechaAncla: string;
  intervaloDias:
  number | null;

  activa: boolean;
  notas: string;
}

/**
 * Período entre un pago y el siguiente.
 *
 * Ejemplo:
 * pago actual: 7 de agosto
 * siguiente pago: 21 de agosto
 * cobertura: 7 de agosto al 20 de agosto
 */
export interface CicloPago {
  id: string;

  configuracionIngresoId:
  string | null;

  fechaPagoProgramada: string;
  fechaPagoReal: string | null;
  fechaSiguientePago: string;

  inicioCobertura: string;
  finCobertura: string;

  /**
   * Mes calendario en el que ocurrió el depósito.
   *
   * Puede contener dos o tres pagos y no determina
   * qué presupuesto financia el ingreso.
   */
  periodoCalendario: string;

  /**
   * Mes presupuestario financiado por este ciclo.
   *
   * Ejemplo:
   * depósito del 30 de julio -> presupuesto de agosto.
   */
  periodoPresupuestario: string;

  /**
   * Posición del ciclo dentro del periodo presupuestario.
   *
   * Cada periodo presupuestario tiene exactamente
   * una primera y una segunda quincena.
   */
  quincenaPresupuestaria:
  | 1
  | 2;

  /**
   * Puede ser 1, 2 o 3 dentro del mes calendario
   * en que ocurrió el depósito.
   */
  numeroPagoMes: number;

  /**
   * Normalmente será 1–26 para pagos cada dos semanas.
   */
  numeroPagoAnual: number;

  estado:
  EstadoCicloPago;
}

/**
 * Ingreso real o proyectado asociado a un ciclo.
 *
 * No contiene `quincena`, porque un mes puede tener
 * dos o tres pagos.
 */
export interface Ingreso {
  id: string;

  configuracionIngresoId:
  string | null;

  cicloPagoId: string;

  descripcion: string;
  monto: number;

  fechaProgramada: string;
  fechaRecibida: string | null;

  periodoCalendario: string;
  numeroPagoMes: number;
  numeroPagoAnual: number;

  fuente: FuenteIngreso;
  estado: EstadoIngreso;

  recurrente: boolean;
  notas: string;
}

export interface NuevoIngreso {
  configuracionIngresoId?:
  string | null;

  cicloPagoId: string;

  descripcion: string;
  monto: number;

  fechaProgramada: string;
  fechaRecibida?:
  string | null;

  fuente: FuenteIngreso;
  estado: EstadoIngreso;

  recurrente: boolean;
  notas: string;
}

/**
 * Tarjeta de crédito administrada por el presupuesto.
 *
 * `saldoInicial` es una fotografía del saldo en
 * `fechaSaldoInicial`. A partir de esa base, el saldo
 * puede calcularse sumando compras y restando pagos
 * asociados a la tarjeta.
 */
export interface TarjetaCredito {
  id: string;
  nombre: string;
  ultimosCuatro: string;

  saldoInicial: number;
  fechaSaldoInicial: string;

  diaCorte: number;
  diaPago: number;

  activa: boolean;

  estrategiaPago:
  EstrategiaPagoTarjeta;

  pagoObjetivo: number | null;
  limiteCredito: number | null;

  notas: string;

  creadoEn?: string;
  actualizadoEn?: string;
}

/**
 * Datos necesarios para registrar una tarjeta.
 *
 * El identificador y las marcas de tiempo son asignados
 * por Firestore.
 */
export interface NuevaTarjetaCredito {
  nombre: string;
  ultimosCuatro: string;

  saldoInicial: number;
  fechaSaldoInicial: string;

  diaCorte: number;
  diaPago: number;

  activa: boolean;

  estrategiaPago:
  EstrategiaPagoTarjeta;

  pagoObjetivo: number | null;
  limiteCredito: number | null;

  notas: string;
}

/**
 * Cambios permitidos al editar o desactivar una tarjeta.
 */
export type ActualizacionTarjetaCredito =
  Partial<NuevaTarjetaCredito>;

export interface GastoVariable {
  id: string;
  concepto: string;
  monto: number;

  /**
   * Categoría que consume presupuesto.
   *
   * `null` significa que la compra pertenece a una categoría de
   * tarjeta sin presupuesto asociado, por ejemplo "Otro".
   */
  categoria:
  CategoriaVariable | null;

  fecha: string;
  creadoEn: string;

  metodoPago?:
  MetodoPagoMovimiento;

  tarjetaId?:
  string | null;

  /**
 * 2B.2A
 *
 * Solo tiene sentido cuando el gasto fue realizado
 * con tarjeta de crédito.
 *
 * Los documentos históricos pueden no contener este campo.
 * En ese caso useBudgetData los interpretará como
 * "contabilizada".
 */
  estadoTarjeta?:
  EstadoTransaccionTarjeta | null;

  /**
   * Identificador de la categoría configurable elegida al registrar
   * la compra. Permite distinguir Supermercado, Gas, Otro y futuras
   * categorías sin ampliar CategoriaVariable.
   */
  categoriaTarjetaId?:
  string | null;

  /**
   * Copia del nombre visible de la categoría en el momento del gasto.
   * Conserva un historial legible aunque la categoría cambie después.
   */
  categoriaTarjetaNombre?:
  string;

  /**
   * Detalle libre del gasto. Es obligatorio cuando la categoría
   * seleccionada tiene requiereComentario=true.
   */
  comentario?:
  string;

  periodoEstadoCuenta?:
  string | null;

  fechaCorteEstimada?:
  string | null;

  fechaPagoEstimada?:
  string | null;
}

export type OrigenFondosPago = "cuenta_gastos" | "cuenta_externa";

/**
 * Pago real a una tarjeta. Solo reduce el efectivo de la Cuenta de gastos
 * cuando sale de ella; no vuelve a descontar el presupuesto de la categoría.
 */
export type EstadoLiquidacionBanco = "pendiente" | "completado";

export interface PagoTarjeta {
  estadoBanco?: EstadoLiquidacionBanco;
  fechaLiquidacionBanco?: string | null;
  /** Missing on historical payments means the configured expense account. */
  origenFondos?: OrigenFondosPago;
  id: string;
  concepto: string;
  monto: number;
  categoria: CategoriaPago;
  fecha: string;
  creadoEn: string;

  tarjetaId?:
  string | null;

  /**
 * 2B.2A
 *
 * Permite distinguir un pago enviado a la tarjeta
 * de un pago que ya fue contabilizado.
 */
  estadoTarjeta?:
  EstadoTransaccionTarjeta | null;

  cicloPagoId?:
  string | null;

  ingresoId?:
  string | null;

  referencia?:
  string;

  notas?:
  string;
}

/**
 * Gasto fijo configurable.
 *
 * `quincenaPresupuestaria` indica cuál de los dos ciclos
 * presupuestarios debe reservar el dinero para este gasto.
 *
 * Un compromiso inactivo conserva su historial, pero deja
 * de aparecer entre los pagos pendientes.
 */
export interface CompromisoFijo {
  id: string;
  descripcion: string;
  monto: number;

  diaVencimiento: number;

  quincenaPresupuestaria:
  Quincena;

  prioridad:
  PrioridadPago;

  metodoPagoPreferido:
  MetodoPagoFijo;

  tarjetaId:
  string | null;

  activo: boolean;

  creadoEn?: string;
  actualizadoEn?: string;
}

/**
 * Datos necesarios para crear un gasto fijo.
 *
 * El identificador y las marcas de tiempo son asignados
 * por Firestore.
 */
export interface NuevoCompromisoFijo {
  descripcion: string;
  monto: number;

  diaVencimiento: number;

  quincenaPresupuestaria:
  Quincena;

  prioridad:
  PrioridadPago;

  metodoPagoPreferido:
  MetodoPagoFijo;

  tarjetaId:
  string | null;

  activo: boolean;
}

/**
 * Cambios permitidos al editar o desactivar un gasto fijo.
 */
export type ActualizacionCompromisoFijo =
  Partial<NuevoCompromisoFijo>;

export interface PagoFijo {
  id: string;
  compromisoId: string;
  descripcion: string;
  monto: number;
  fecha: string;
  metodo: MetodoPagoFijo;
  periodicidad:
  PeriodicidadPagoFijo;
  referencia: string;
  notas: string;

  cicloPagoId?:
  string | null;

  ingresoId?:
  string | null;

  tarjetaId?:
  string | null;

  /**
 * 2B.2A
 *
 * Estado del cargo cuando este compromiso fijo
 * fue pagado utilizando una tarjeta.
 */
  estadoTarjeta?:
  EstadoTransaccionTarjeta | null;
}

export type Movimiento =
  | ({
    tipo: "gasto";
  } & GastoVariable)
  | ({
    tipo: "pago";
  } & PagoTarjeta);

export interface NuevoGastoVariable {
  tipo: "gasto";
  concepto: string;
  monto: number;

  /**
   * Categoría presupuestaria asociada a la categoría configurable.
   * Puede ser null para compras que no deben consumir Comida ni Gas.
   */
  categoria:
  CategoriaVariable | null;

  fecha: string;

  metodoPago?:
  MetodoPagoMovimiento;

  tarjetaId?:
  string | null;

  estadoTarjeta?:
  EstadoTransaccionTarjeta | null;

  categoriaTarjetaId:
  string;

  categoriaTarjetaNombre:
  string;

  comentario:
  string;
}

export interface NuevoPagoTarjeta {
  estadoBanco?: EstadoLiquidacionBanco;
  fechaLiquidacionBanco?: string | null;
  origenFondos?: OrigenFondosPago;
  tipo: "pago";
  concepto: string;
  monto: number;
  categoria: CategoriaPago;
  fecha: string;

  tarjetaId?:
  string | null;

  estadoTarjeta?:
  EstadoTransaccionTarjeta | null;

  cicloPagoId?:
  string | null;

  ingresoId?:
  string | null;

  referencia?:
  string;

  notas?:
  string;
}

export type NuevoMovimiento =
  | NuevoGastoVariable
  | NuevoPagoTarjeta;

export interface NuevoPagoFijo {
  compromiso:
  CompromisoFijo;

  monto: number;
  fecha: string;
  metodo: MetodoPagoFijo;

  periodicidad:
  PeriodicidadPagoFijo;

  referencia: string;
  notas: string;

  cicloPagoId?:
  string | null;

  ingresoId?:
  string | null;

  tarjetaId?:
  string | null;
}

export interface ResumenCategoria {
  key: CategoriaVariable;

  saldoMes: number;
  disponibleMes: number;
  porcentajeMes: number;

  saldoQuincena: number;
  disponibleQuincena: number;
  porcentajeQuincena: number;
}

export type EstadoPagoFijo =
  | "pagado"
  | "parcial"
  | "pendiente";

export interface ResumenFijo {
  compromiso:
  CompromisoFijo;

  registrosMes:
  PagoFijo[];

  pagadoMes: number;
  pagadoQuincena: number;
  pendienteMes: number;
  porcentajePagado: number;

  ultimoPago:
  PagoFijo | null;

  estado:
  EstadoPagoFijo;
}

export interface CicloTarjeta {
  tarjetaId: string;

  inicioCiclo: string;
  fechaCorte: string;
  fechaPago: string;

  periodoEstadoCuenta: string;
}

export interface ResumenTarjeta {
  tarjeta:
  TarjetaCredito;

  ciclo:
  CicloTarjeta;

  saldoAlCorte: number;
  comprasPosterioresAlCorte: number;

  pagosAplicados: number;
  pagoMinimo: number;
  pagoRecomendado: number;
  saldoPendiente: number;
}

/**
 * Obligación asignada al ciclo cuyo ingreso debe
 * financiarla.
 */
export interface ObligacionFlujo {
  id: string;
  origenId: string;

  cicloPagoId: string;

  tipo:
  TipoObligacionFlujo;

  descripcion: string;
  prioridad:
  PrioridadPago;

  montoProgramado: number;
  montoReservado: number;
  montoPagado: number;
  montoPendiente: number;

  fechaVencimiento: string;

  estado:
  EstadoObligacion;

  tarjetaId:
  string | null;
}

/**
 * Consolidado de un ciclo de pago real.
 */
export interface ResumenFlujoCicloPago {
  ciclo:
  CicloPago;

  ingresosProgramados: number;
  ingresosRecibidos: number;

  gastosFijosReservados: number;
  tarjetasReservadas: number;
  variablesPagadasEnEfectivo: number;

  totalReservado: number;
  totalPagado: number;

  disponibleProyectado: number;
  disponibleReal: number;

  deficitProyectado: number;
  deficitReal: number;

  obligaciones:
  ObligacionFlujo[];
}

/**
 * Alias temporal para evitar romper imports futuros
 * mientras se elimina el término "quincenal".
 */
export type ResumenFlujoQuincenal =
  ResumenFlujoCicloPago;
