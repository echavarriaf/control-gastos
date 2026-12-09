import { crearResumenTarjeta } from "@/lib/budget/credit-cards/summary";
import { aplicarPlanesCuotas } from "@/lib/budget/installments/summary";
// Prepara alertas de presupuesto y tarjetas antes de solicitar su reserva.
import { CATEGORY_KEYS } from "./types";
import { calcularCarryOverQuincenal } from "@/lib/budget/carry-over";
import type {
  AlertaPresupuestoPendiente,
  AlertaTarjetaPendiente,
  PrepararAlertasPresupuestoArgs,
  PrepararAlertasTarjetasArgs,
} from "./types";
import { sumarMontos } from "./utils";
import { reclamarAlertaPresupuesto } from "./budget-alert-state";
import { obtenerFechaZonaHorariaISO } from "./dates";
import { calcularEstadoPagoTarjeta } from "./card-calculations";
import { reclamarAlertaTarjeta } from "./card-alert-state";

export async function prepararAlertasPresupuesto({
  uid,
  periodo,
  quincena,
  limites,
  datos,
}: PrepararAlertasPresupuestoArgs): Promise<
  AlertaPresupuestoPendiente[]
> {
  const alertas:
    AlertaPresupuestoPendiente[] =
      [];

  const carry = calcularCarryOverQuincenal({
    movimientos: datos.gastos.flatMap(movimiento => movimiento.categoria === null ? [] : [{ ...movimiento, categoria: movimiento.categoria }]),
    limites, periodoObjetivo: periodo, quincenaObjetivo: quincena,
  });

  for (
    const categoria of
    CATEGORY_KEYS
  ) {
    const gastosCategoria =
      datos.gastos.filter(
        (
          movimiento,
        ) =>
          movimiento.categoria === categoria && movimiento.periodo === periodo,
      );

    const saldoMensual =
      Math.max(
        sumarMontos(
          gastosCategoria,
        ),
        0,
      );

    const alertaMensual =
      await reclamarAlertaPresupuesto({
        uid,

        categoria,

        periodo,

        alcance:
          "mensual",

        quincena:
          null,

        saldo:
          saldoMensual,

        limite:
          limites[
            categoria
          ].mensual,
      });

    if (
      alertaMensual
    ) {
      alertas.push(
        alertaMensual,
      );
    }

    const saldoQuincenal = carry[categoria].consumoAjustadoQuincena;

    const alertaQuincenal =
      await reclamarAlertaPresupuesto({
        uid,

        categoria,

        periodo,

        alcance:
          "quincenal",

        quincena,

        saldo:
          saldoQuincenal,

        limite:
          limites[
            categoria
          ].quincenal,
      });

    if (
      alertaQuincenal
    ) {
      alertas.push(
        alertaQuincenal,
      );
    }
  }

  return alertas;
}

export async function prepararAlertasTarjetas({
  uid,
  ahora,
  datos,
}: PrepararAlertasTarjetasArgs): Promise<
  AlertaTarjetaPendiente[]
> {
  const alertas:
    AlertaTarjetaPendiente[] =
      [];

  const hoyISO =
    obtenerFechaZonaHorariaISO(
      ahora,
    );

  for (
    const tarjeta of
    datos.tarjetas
  ) {
    const movimientos =
      datos.movimientos.filter(
        (
          movimiento,
        ) =>
          movimiento.tarjetaId ===
          tarjeta.id,
      );

    const estado =
      calcularEstadoPagoTarjeta({
        tarjeta,

        movimientos,

        hoyISO,
      });

    if (datos.financiacion?.planes.some(p => p.tarjetaId === tarjeta.id && p.estado === "activo")) {
      const f = datos.financiacion;
      const card = f.tarjetas.find(t => t.id === tarjeta.id);
      if (!card) throw new Error("Falta la tarjeta de un plan activo.");
      const [y, m, d] = hoyISO.split("-").map(Number);
      const fecha = new Date(y, m - 1, d, 12);
      const r = aplicarPlanesCuotas(crearResumenTarjeta(card, f.gastos, f.pagosFijos, f.pagos, fecha), f.planes, f.gastos, f.pagos, fecha);
      // An unverified allocation must never generate a full-financed-balance alert.
      estado.requierePrincipal = Boolean(estado.estadoVentana) && !r.financiacion?.error && r.montoPagoTotal > 0;
      estado.montoPrincipal = r.financiacion?.error ? 0 : r.montoPagoTotal;
      estado.requiereAdicional = false;
      estado.montoAdicional = 0;
    }

    const principal =
      await reclamarAlertaTarjeta({
        uid,

        tarjeta,

        clase:
          "principal",

        activa:
          estado.requierePrincipal,

        monto:
          estado.montoPrincipal,

        calendario:
          estado.calendario,

        estadoVentana:
          estado.estadoVentana,
      });

    if (
      principal
    ) {
      alertas.push(
        principal,
      );
    }

    const adicional =
      await reclamarAlertaTarjeta({
        uid,

        tarjeta,

        clase:
          "adicional",

        activa:
          estado.requiereAdicional,

        monto:
          estado.montoAdicional,

        calendario:
          estado.calendario,

        estadoVentana:
          estado.estadoVentana,
      });

    if (
      adicional
    ) {
      alertas.push(
        adicional,
      );
    }
  }

  return alertas;
}
