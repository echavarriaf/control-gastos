import { retiroTarjetaPendiente } from "../card-payment-settlement";
import { pagoTarjetaSaleDeCuenta } from "../payment-origin";
// Resumen financiero determinista de una tarjeta, sin React ni acceso a datos.
import type { GastoVariable, PagoFijo, PagoTarjeta, TarjetaCredito } from "@/lib/budget/types";
import type { ResumenTarjetaActual } from "./types";
import { sumarCargosFijosDesdeSaldo, sumarComprasDesdeSaldo, sumarPagosDesdeSaldo } from "./timeline";
import { TOLERANCIA_SALDO, redondearMoneda } from "./money";
import { evaluarActividadPosteriorCobertura, evaluarCoberturaCorte } from "./payment-coverage";
import { esTransaccionTarjetaContabilizada } from "./transaction-state";
import {
  calcularCalendarioPagoTarjeta,
  evaluarVentanaPagoTarjeta,
} from "@/lib/budget/credit-card-payment-calendar";

export function clasificarTransaccionesTarjeta(
  gastos: GastoVariable[],
  pagosFijos: PagoFijo[],
  pagos: PagoTarjeta[],
) {
  const gastosContabilizados =
    gastos.filter(
      esTransaccionTarjetaContabilizada,
    );

  const gastosPendientes =
    gastos.filter(
      (gasto) => !esTransaccionTarjetaContabilizada(gasto),
    );

  /**
   * Los pagos fijos se contabilizan inmediatamente.
   * No existe estado pendiente para PagoFijo.
   */
  const pagosFijosContabilizados =
    pagosFijos;

  const pagosContabilizados =
    pagos.filter(
      esTransaccionTarjetaContabilizada,
    );

  const pagosPendientesTarjeta =
    pagos.filter(
      (pago) => !esTransaccionTarjetaContabilizada(pago),
    );

  return {
    gastosContabilizados,
    gastosPendientes,
    pagosFijosContabilizados,
    pagosContabilizados,
    pagosPendientesTarjeta,
  };
}

/**
 * Construye el resumen completo.
 */
export function crearResumenTarjeta(
  tarjeta:
    TarjetaCredito,

  gastos:
    GastoVariable[],

  pagosFijos:
    PagoFijo[],

  pagos:
    PagoTarjeta[],

  fechaReferencia:
    Date,
): ResumenTarjetaActual {
  const {
  gastosContabilizados,
  gastosPendientes,
  pagosFijosContabilizados,
  pagosContabilizados,
  pagosPendientesTarjeta,
} =
  clasificarTransaccionesTarjeta(
    gastos,
    pagosFijos,
    pagos,
  );

  /**
 * Solo las transacciones contabilizadas modifican
 * el saldo oficial de la tarjeta.
 */
  const comprasDesdeSaldo =
    sumarComprasDesdeSaldo(
      tarjeta,
      gastosContabilizados,
    );

  const cargosFijosDesdeSaldo =
    sumarCargosFijosDesdeSaldo(
      tarjeta,
      pagosFijosContabilizados,
    );

  const pagosDesdeSaldo =
    sumarPagosDesdeSaldo(
      tarjeta,
      pagosContabilizados,
    );

  /**
   * Las pendientes se calculan aparte.
   */
  const comprasPendientes =
    sumarComprasDesdeSaldo(
      tarjeta,
      gastosPendientes,
    );

  const pagosPendientes =
    sumarPagosDesdeSaldo(
      tarjeta,
      pagosPendientesTarjeta,
    );

  const totalCargosPendientes =
    redondearMoneda(
      comprasPendientes
    );

  const saldoCalculado =
    redondearMoneda(
      tarjeta.saldoInicial +
      comprasDesdeSaldo +
      cargosFijosDesdeSaldo -
      pagosDesdeSaldo,
    );

  const saldoActual =
    redondearMoneda(
      Math.max(
        saldoCalculado,
        0,
      ),
    );

  const creditoAFavor =
    redondearMoneda(
      Math.max(
        -saldoCalculado,
        0,
      ),
    );

  /**
 * Saldo esperado cuando las transacciones pendientes
 * terminen de contabilizarse.
 *
 * Este valor NO sustituye saldoActual.
 */
  const saldoProyectadoCalculado =
    redondearMoneda(
      saldoCalculado +
      totalCargosPendientes -
      pagosPendientes,
    );

  const saldoProyectado =
    redondearMoneda(
      Math.max(
        saldoProyectadoCalculado,
        0,
      ),
    );

  const montoPagoTotal =
    saldoActual;

  const creditoDisponible =
    tarjeta.limiteCredito ===
      null
      ? null
      : redondearMoneda(
        Math.max(
          tarjeta
            .limiteCredito -
          saldoCalculado,
          0,
        ),
      );

  const porcentajeUtilizado =
    tarjeta.limiteCredito ===
      null ||
      tarjeta.limiteCredito <=
      0
      ? null
      : Math.max(
        0,
        (
          saldoActual /
          tarjeta
            .limiteCredito
        ) *
        100,
      );

  /**
   * 1C.2F
   */
  const cobertura =
    evaluarCoberturaCorte(
      tarjeta,
      gastosContabilizados,
      pagosFijosContabilizados,
      pagosContabilizados,
      fechaReferencia,
    );

  /**
   * 1C.2G
   */
  const actividadPosterior =
    evaluarActividadPosteriorCobertura(
      tarjeta,
      gastosContabilizados,
      pagosFijosContabilizados,
      pagosContabilizados,
      fechaReferencia,
      cobertura,
    );

  /**
* ============================================================
* 2B.2B
* MONTO QUE REALMENTE DEBE RESERVAR LA CUENTA
* ============================================================
*
* Separamos:
*
* 1. deuda contabilizada que ya está dentro de su ventana
*    de pago;
*
* Las compras pendientes solo participan en los importes pendientes
* y proyectados; no requieren reserva bancaria hasta contabilizarse.
*
* 2. retiros bancarios pendientes, independientemente del estado
*    del emisor, y fondos ya enviados que no se deben exigir otra vez.
*/

  const calendarioPago =
    calcularCalendarioPagoTarjeta(
      tarjeta.diaCorte,
      fechaReferencia,
    );

  const evaluacionPagoPrincipal =
    evaluarVentanaPagoTarjeta({
      calendario:
        calendarioPago,

      montoPagoTotal,

      activa:
        tarjeta.activa,
    });

  const evaluacionPagoAdicional =
    evaluarVentanaPagoTarjeta({
      calendario:
        calendarioPago,

      montoPagoTotal:
        actividadPosterior
          .saldoAdicionalAntesCorte,

      activa:
        tarjeta.activa,
    });

  /**
   * Parte CONTABILIZADA de la deuda que ya requiere
   * reserva bancaria según la ventana de pago.
   */
  let montoReservaContabilizada =
    0;

  /**
   * El pago principal todavía está pendiente.
   */
  if (
    !cobertura.corteCubierto &&
    evaluacionPagoPrincipal
      .requiereAccion &&
    montoPagoTotal >
    TOLERANCIA_SALDO
  ) {
    montoReservaContabilizada =
      montoPagoTotal;
  }

  /**
   * El pago principal ya fue cubierto, pero aparecieron
   * nuevos cargos contabilizados que también necesitan
   * pagarse antes del corte.
   */
  if (
    cobertura.corteCubierto &&
    actividadPosterior
      .requierePagoAdicionalAntesCorte &&
    evaluacionPagoAdicional
      .requiereAccion &&
    actividadPosterior
      .saldoAdicionalAntesCorte >
    TOLERANCIA_SALDO
  ) {
    montoReservaContabilizada =
      actividadPosterior
        .saldoAdicionalAntesCorte;
  }

  montoReservaContabilizada =
    redondearMoneda(
      Math.max(
        montoReservaContabilizada,
        0,
      ),
    );

  // Issuer posting and bank settlement are independent. Unposted operating
  // payments already fund the obligation, whether withdrawn or still reserved.
  const pagosPropios = pagos.filter(pago => pago.tarjetaId === tarjeta.id && pagoTarjetaSaleDeCuenta(pago)
    && Number.isFinite(pago.monto) && pago.monto > 0);
  const retirosPendientes = redondearMoneda(pagosPropios.filter(retiroTarjetaPendiente)
    .reduce((total, pago) => total + pago.monto, 0));
  const enviadosSinContabilizar = redondearMoneda(pagosPropios.filter(pago => !esTransaccionTarjetaContabilizada(pago))
    .reduce((total, pago) => total + pago.monto, 0));
  const montoReservarCuenta = redondearMoneda(retirosPendientes
    + Math.max(montoReservaContabilizada - enviadosSinContabilizar, 0));

  return {
    tarjeta,

    comprasDesdeSaldo,
    cargosFijosDesdeSaldo,
    pagosDesdeSaldo,

    comprasPendientes,
    pagosPendientes,
    totalCargosPendientes,
    saldoProyectado,

    saldoActual,
    creditoAFavor,
    montoPagoTotal,
    montoReservarCuenta,
    creditoDisponible,
    porcentajeUtilizado,

    saldoAlInicioVentana:
      cobertura
        .saldoAlInicioVentana,

    montoObjetivoVentana:
      cobertura
        .montoObjetivoVentana,

    corteCubierto:
      cobertura
        .corteCubierto,

    pagoPrincipalCorteRealizado:
      cobertura
        .pagoPrincipalCorteRealizado,

    pagoPrincipalCorte:
      cobertura
        .pagoPrincipalCorte,

    comprasPosterioresCobertura:
      actividadPosterior
        .comprasPosterioresCobertura,

    pagosPosterioresCobertura:
      actividadPosterior
        .pagosPosterioresCobertura,

    saldoAdicionalAntesCorte:
      actividadPosterior
        .saldoAdicionalAntesCorte,

    requierePagoAdicionalAntesCorte:
      actividadPosterior
        .requierePagoAdicionalAntesCorte,
  };
}
