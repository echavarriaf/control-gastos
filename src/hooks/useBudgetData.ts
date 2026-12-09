"use client";
import { esStaging } from "@/lib/app-environment";

import { normalizarEstadoBanco, fechaRetiroTarjeta } from "@/lib/budget/card-payment-settlement";

import { addDocConHistorial as addDoc, setDocConHistorial as setDoc, updateDocConHistorial as updateDoc } from "@/lib/history/client-writes";

import { useEffect, useRef, useState } from "react";
import { contabilizarTransaccionTarjeta } from "@/lib/budget/confirm-card-transaction";
import { esMovimientoTarjetaPendiente } from "@/lib/budget/credit-cards/transaction-state";
import {
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";

import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase";
import { enviarAPapelera } from "@/lib/movement-trash/client";
import { normalizarOrigenFondosPago, validarOrigenFondosPago } from "@/lib/budget/payment-origin";
import {
  getUserCollection,
  getUserConfigDocument,
  getUserDocument,
} from "@/lib/firestore/user-paths";
import {
  COMPROMISOS_FIJOS,
  CATEGORIAS_VARIABLES,
  LIMITES_PREDETERMINADOS,
} from "@/lib/budget/constants";

import {
  normalizarCreadoEn,
  normalizarEstadoTarjeta,
  normalizarMetodoMovimiento,
  normalizarTarjetaId,
  ordenarPorFechaYCreacion,
} from "@/lib/budget/budget-data-normalizers";

import type {
  GastoVariable,
  LimitesVariables,
  Movimiento,
  NuevoMovimiento,
  NuevoPagoFijo,
  PagoFijo,
  PagoTarjeta,
} from "@/lib/budget/types";
import {
  convertirFechaInputAISO,
  normalizarCategoriaGasto,
  normalizarCategoriaPago,
  normalizarLimites,
  normalizarMetodoPago,
  normalizarMonto,
  normalizarPeriodicidad,
  obtenerQuincena,
} from "@/lib/budget/utils";

const PUSH_EVALUATION_ENABLED = !esStaging;

interface RespuestaEvaluacionPush {
  ok?: boolean;
  error?: unknown;
  detalle?: unknown;
}

/**
 * Solicita al servidor que recalcule las alertas push.
 *
 * La llamada incluye el Firebase ID Token del usuario
 * autenticado. El servidor verifica el token y comprueba
 * allowedUsers/{uid}.activo antes de ejecutar Firebase Admin.
 */
async function evaluarAlertasPush(): Promise<void> {
  const currentUser =
    auth.currentUser;

  if (!currentUser) {
    throw new Error(
      "No existe una sesión autenticada para evaluar las alertas push.",
    );
  }

  const idToken =
    await currentUser.getIdToken();

  const response =
    await fetch(
      "/api/push/evaluate",
      {
        method: "POST",
        credentials:
          "same-origin",
        cache: "no-store",
        keepalive: true,
        headers: {
          Accept:
            "application/json",
          Authorization:
            `Bearer ${idToken}`,
        },
      },
    );

  const payload =
    (await response
      .json()
      .catch(
        () => null,
      )) as RespuestaEvaluacionPush | null;

  if (!response.ok) {
    const mensaje =
      typeof payload?.error ===
        "string"
        ? payload.error
        : `La evaluación push respondió con HTTP ${response.status}.`;

    throw new Error(
      mensaje,
    );
  }

  if (payload?.ok !== true) {
    throw new Error(
      "La evaluación push no confirmó una respuesta válida.",
    );
  }
}

export function useBudgetData() {
  const { user, authorized } = useAuth();

  const uid =
    authorized
      ? user?.uid ?? null
      : null;

  const [gastos, setGastos] = useState<GastoVariable[]>([]);
  const [pagos, setPagos] = useState<PagoTarjeta[]>([]);
  const [pagosFijos, setPagosFijos] = useState<PagoFijo[]>([]);
  const [limites, setLimites] = useState<LimitesVariables>(
    LIMITES_PREDETERMINADOS,
  );

  const [cargandoGastos, setCargandoGastos] = useState(true);
  const [cargandoPagos, setCargandoPagos] = useState(true);
  const [cargandoPagosFijos, setCargandoPagosFijos] = useState(true);
  const [cargandoLimites, setCargandoLimites] = useState(true);

  const [guardandoMovimiento, setGuardandoMovimiento] = useState(false);
  const [guardandoPagoFijo, setGuardandoPagoFijo] = useState(false);
  const [guardandoLimites, setGuardandoLimites] = useState(false);
  const [actualizandoMovimientoId, setActualizandoMovimientoId] = useState<string | null>(null);
  const confirmacionEnCurso = useRef(false);
  const [confirmandoMovimientoId, setConfirmandoMovimientoId] = useState<string | null>(null);
  const [actualizandoPagoFijoId, setActualizandoPagoFijoId] = useState<string | null>(null)
  const [eliminandoMovimientoId, setEliminandoMovimientoId] = useState<
    string | null
  >(null);
  const [eliminandoPagoFijoId, setEliminandoPagoFijoId] = useState<
    string | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const consulta = query(
      getUserCollection(uid, "gastos"),
      orderBy("fecha", "desc"),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const registros = snapshot.docs.flatMap((documento) => {
          const data = documento.data();
          const categoria =
            normalizarCategoriaGasto(
              data.categoria,
            );

          /*
           * `null` es una categoría válida para compras como "Otro".
           * Solo descartamos documentos cuyo valor original no sea null
           * y tampoco pueda normalizarse como Comida o Gas.
           */
          if (
            data.categoria !== null &&
            categoria === null
          ) {
            return [];
          }

          const fecha =
            typeof data.fecha === "string"
              ? data.fecha
              : new Date().toISOString();

          const categoriaTarjetaId =
            normalizarTarjetaId(
              data.categoriaTarjetaId,
            );

          const categoriaTarjetaNombre =
            typeof data.categoriaTarjetaNombre ===
              "string" &&
              data.categoriaTarjetaNombre.trim()
              ? data.categoriaTarjetaNombre.trim()
              : categoria
                ? CATEGORIAS_VARIABLES[
                  categoria
                ].label
                : "Otro";

          const metodoPago =
            normalizarMetodoMovimiento(
              data.metodoPago,
            );

          const tarjetaId =
            normalizarTarjetaId(
              data.tarjetaId,
            );

          const estadoTarjeta =
            normalizarEstadoTarjeta(
              data.estadoTarjeta,
              metodoPago === "tarjeta_credito" &&
              tarjetaId !== null,
            );

          return [
            {
              id: documento.id,
              concepto:
                typeof data.concepto === "string"
                  ? data.concepto
                  : "Gasto sin descripción",
              monto: normalizarMonto(data.monto, 0),
              categoria,
              fecha,
              creadoEn: normalizarCreadoEn(
                data.creadoEn,
                fecha,
              ),

              /**
               * TARJETAS - 2. Recupera la tarjeta usada
               * y el método de pago desde Firestore.
               */
              metodoPago,

              tarjetaId,

              estadoTarjeta,

              categoriaTarjetaId,
              categoriaTarjetaNombre,

              comentario:
                typeof data.comentario ===
                  "string"
                  ? data.comentario
                    .trim()
                  : "",
            } satisfies GastoVariable,
          ];
        });

        setGastos(registros.sort(ordenarPorFechaYCreacion));
        setCargandoGastos(false);
      },
      (snapshotError) => {
        console.error(snapshotError);
        setError("No se pudieron cargar los gastos.");
        setCargandoGastos(false);
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const consulta = query(
      getUserCollection(uid, "pagosTarjeta"),
      orderBy("fecha", "desc"),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const registros = snapshot.docs.map((documento) => {
          const data = documento.data();
          const fecha =
            typeof data.fecha === "string"
              ? data.fecha
              : new Date().toISOString();

          return {
            id: documento.id,
            origenFondos: normalizarOrigenFondosPago(data.origenFondos),
            estadoBanco: normalizarEstadoBanco(data),
            fechaLiquidacionBanco: normalizarEstadoBanco(data) === "completado" ? fechaRetiroTarjeta(data) : null,
            concepto:
              typeof data.concepto === "string"
                ? data.concepto
                : typeof data.tarjeta === "string"
                  ? data.tarjeta
                  : "Pago a tarjeta",
            monto: normalizarMonto(data.monto, 0),
            categoria: normalizarCategoriaPago(data.categoria),
            fecha,
            creadoEn: normalizarCreadoEn(
              data.creadoEn,
              fecha,
            ),

            tarjetaId:
              normalizarTarjetaId(
                data.tarjetaId,
              ),
            /**
             * 2B.2A
             *
             * Un pago histórico sin estado explícito se considera
             * contabilizado para conservar el comportamiento existente.
             */
            estadoTarjeta:
              normalizarEstadoTarjeta(
                data.estadoTarjeta,
                true,
              ),

            referencia:
              typeof data.referencia ===
                "string"
                ? data.referencia
                : "",

            notas:
              typeof data.notas ===
                "string"
                ? data.notas
                : "",
          } satisfies PagoTarjeta;
        });

        setPagos(registros.sort(ordenarPorFechaYCreacion));
        setCargandoPagos(false);
      },
      (snapshotError) => {
        console.error(snapshotError);
        setError("No se pudieron cargar los pagos de tarjetas.");
        setCargandoPagos(false);
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const consulta = query(
      getUserCollection(uid, "pagosFijos"),
      orderBy("fecha", "desc"),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const registros = snapshot.docs.map((documento) => {
          const data = documento.data();
          const compromiso = COMPROMISOS_FIJOS.find(
            (item) => item.id === data.compromisoId,
          );
          const metodo =
            normalizarMetodoPago(
              data.metodo,
            );

          const tarjetaId =
            normalizarTarjetaId(
              data.tarjetaId,
            );

          /**
         * Los pagos fijos se consideran contabilizados
         * desde el momento en que se registran.
         *
         * No existe estado "pendiente" para PagoFijo.
         */
          const estadoTarjeta =
            metodo === "tarjeta" &&
              tarjetaId !== null
              ? "contabilizada"
              : null;

          return {
            id: documento.id,
            compromisoId:
              typeof data.compromisoId === "string"
                ? data.compromisoId
                : "sin-asignar",
            descripcion:
              typeof data.descripcion === "string"
                ? data.descripcion
                : compromiso?.descripcion ?? "Pago fijo",
            monto: normalizarMonto(data.monto, 0),
            fecha:
              typeof data.fecha === "string"
                ? data.fecha
                : new Date().toISOString(),
            metodo,

            periodicidad:
              normalizarPeriodicidad(
                data.periodicidad,
              ),

            tarjetaId,

            estadoTarjeta,

            referencia:
              typeof data.referencia ===
                "string"
                ? data.referencia
                : "",

            notas:
              typeof data.notas ===
                "string"
                ? data.notas
                : "",
          } satisfies PagoFijo;
        });

        setPagosFijos(registros);
        setCargandoPagosFijos(false);
      },
      (snapshotError) => {
        console.error(snapshotError);
        setError("No se pudieron cargar los pagos de gastos fijos.");
        setCargandoPagosFijos(false);
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const referencia = getUserConfigDocument(
      uid,
      "presupuestoFelo",
    );

    return onSnapshot(
      referencia,
      (snapshot) => {
        setLimites(
          snapshot.exists()
            ? normalizarLimites(snapshot.data().limites)
            : LIMITES_PREDETERMINADOS,
        );
        setCargandoLimites(false);
      },
      (snapshotError) => {
        console.error(snapshotError);
        setError("No se pudo cargar la configuración del presupuesto.");
        setCargandoLimites(false);
      },
    );
  }, [uid]);

  const registrarMovimiento = async (
    movimiento: NuevoMovimiento,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para guardar el movimiento.",
      );
      return false;
    }

    setGuardandoMovimiento(true);
    setError(null);

    try {
      if (movimiento.tipo === "gasto") {
        await addDoc(getUserCollection(uid, "gastos"), {
          concepto: movimiento.concepto.trim(),
          monto: movimiento.monto,

          /*
           * La categoría presupuestaria puede ser null. De esta forma
           * "Otro" aumenta la deuda de la tarjeta, pero no consume
           * los límites ni el carry-over de Comida o Gas.
           */
          categoria:
            movimiento.categoria,

          categoriaTarjetaId:
            movimiento.categoriaTarjetaId
              .trim(),

          categoriaTarjetaNombre:
            movimiento.categoriaTarjetaNombre
              .trim(),

          comentario:
            movimiento.comentario
              .trim(),

          fecha: convertirFechaInputAISO(movimiento.fecha),

          /**
           * TARJETAS - 3. Persiste la tarjeta seleccionada
           * para aumentar posteriormente su saldo.
           */
          metodoPago:
            movimiento.metodoPago ??
            (
              movimiento.tarjetaId
                ? "tarjeta_credito"
                : "debito"
            ),

          tarjetaId:
            movimiento.tarjetaId ??
            null,

          /**
           * 2B.2A
           *
           * Hasta conectar el selector en la UI, las transacciones
           * nuevas mantienen el comportamiento existente:
           * se consideran contabilizadas por defecto.
           */
          estadoTarjeta:
            movimiento.tarjetaId
              ? movimiento.estadoTarjeta ??
              "contabilizada"
              : null,

          creadoEn: serverTimestamp(),
        });
      } else {
        await addDoc(getUserCollection(uid, "pagosTarjeta"), {
          origenFondos: validarOrigenFondosPago(movimiento.origenFondos),
          estadoBanco: normalizarEstadoBanco(movimiento),
          fechaLiquidacionBanco: normalizarEstadoBanco(movimiento) === "completado" ? fechaRetiroTarjeta(movimiento) : null,
          concepto: movimiento.concepto.trim(),
          tarjeta: movimiento.concepto.trim(),
          monto: movimiento.monto,
          categoria: movimiento.categoria,
          fecha: convertirFechaInputAISO(movimiento.fecha),

          tarjetaId:
            movimiento.tarjetaId ??
            null,

          estadoTarjeta:
            movimiento.estadoTarjeta ??
            "contabilizada",

          referencia:
            movimiento.referencia
              ?.trim() ?? "",

          notas:
            movimiento.notas
              ?.trim() ?? "",

          creadoEn: serverTimestamp(),
        });
      }

      try {
        if (PUSH_EVALUATION_ENABLED) {
          await evaluarAlertasPush();
        }
      } catch (pushError) {
        console.error(
          "El movimiento se guardó, pero no se pudieron evaluar las alertas push.",
          pushError,
        );

        setError(
          "El movimiento se guardó, pero no se pudieron evaluar las alertas push.",
        );
      }

      return true;
    } catch (guardarError) {
      console.error(guardarError);
      setError("No se pudo guardar el movimiento. Revisa Firebase.");
      return false;
    } finally {
      setGuardandoMovimiento(false);
    }
  };

  const registrarPagoFijo = async (
    pago: NuevoPagoFijo,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para registrar el pago fijo.",
      );

      return false;
    }

    setError(null);

    /**
     * ============================================================
     * 2B.2 — PAGO FIJO CON TARJETA
     * ============================================================
     *
     * Prioridad:
     *
     * 1. tarjetaId enviada explícitamente por el pago;
     * 2. tarjeta configurada en el compromiso fijo;
     * 3. null cuando el método no es tarjeta.
     *
     * Esto permite que el modal actual siga funcionando aunque
     * todavía no envíe tarjetaId directamente.
     */
    const tarjetaId =
      pago.metodo ===
        "tarjeta"
        ? normalizarTarjetaId(
          pago.tarjetaId ??
          pago.compromiso
            .tarjetaId,
        )
        : null;

    /**
     * Si se eligió tarjeta, no permitimos crear un pago ambiguo.
     *
     * Firestore Rules también lo impide, pero validarlo aquí
     * produce un mensaje útil en la interfaz.
     */
    if (
      pago.metodo ===
      "tarjeta" &&
      !tarjetaId
    ) {
      setError(
        "Este gasto fijo está marcado como pago con tarjeta, pero no tiene una tarjeta configurada.",
      );

      return false;
    }

    setGuardandoPagoFijo(true);

    try {
      await addDoc(
        getUserCollection(
          uid,
          "pagosFijos",
        ),
        {
          compromisoId:
            pago.compromiso.id,

          descripcion:
            pago.compromiso
              .descripcion,

          monto:
            pago.monto,

          fecha:
            convertirFechaInputAISO(
              pago.fecha,
            ),

          metodo:
            pago.metodo,

          periodicidad:
            pago.periodicidad,

          quincena:
            obtenerQuincena(
              new Date(
                `${pago.fecha}T12:00:00`,
              ),
            ),

          periodo:
            pago.fecha.slice(
              0,
              7,
            ),

          /**
           * 2B.2
           *
           * Permite reconocer posteriormente que este gasto
           * fijo ya está contenido dentro de la deuda de
           * una tarjeta específica.
           */
          tarjetaId,

          /**
           * Los pagos fijos se consideran contabilizados
           * inmediatamente al registrarse.
           *
           * No existe estado "pendiente" para PagoFijo.
           */
          estadoTarjeta:
            pago.metodo === "tarjeta"
              ? "contabilizada"
              : null,

          referencia:
            pago.referencia.trim(),

          notas:
            pago.notas.trim(),

          creadoEn:
            serverTimestamp(),
        },
      );

      return true;
    } catch (guardarError) {
      console.error(
        guardarError,
      );

      setError(
        "No se pudo registrar el pago fijo.",
      );

      return false;
    } finally {
      setGuardandoPagoFijo(
        false,
      );
    }
  };

  /**
 * ============================================================
 * 2B.2C — ACTUALIZAR MOVIMIENTO
 * ============================================================
 *
 * Actualiza un gasto variable o un pago a tarjeta sin
 * eliminar y volver a crear el documento.
 *
 * Conserva:
 * - id
 * - creadoEn
 *
 * Actualiza:
 * - datos financieros
 * - estado pendiente/contabilizada
 * - actualizadoEn
 */
  const actualizarMovimiento = async (
    movimientoActual: Movimiento,
    cambios: NuevoMovimiento,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para actualizar el movimiento.",
      );

      return false;
    }

    /**
     * No permitimos convertir un gasto en pago de tarjeta
     * ni viceversa porque pertenecen a colecciones distintas.
     */
    if (
      movimientoActual.tipo !==
      cambios.tipo
    ) {
      setError(
        "No se puede cambiar el tipo del movimiento durante la edición.",
      );

      return false;
    }

    const idActualizacion =
      `${movimientoActual.tipo}-${movimientoActual.id}`;

    setActualizandoMovimientoId(
      idActualizacion,
    );

    setError(null);

    try {
      if (
        cambios.tipo ===
        "gasto"
      ) {
        const tarjetaId =
          cambios.tarjetaId ??
          null;

        const metodoPago =
          cambios.metodoPago ??
          (
            tarjetaId
              ? "tarjeta_credito"
              : "debito"
          );

        const estadoTarjeta =
          normalizarEstadoTarjeta(
            cambios.estadoTarjeta,
            metodoPago ===
            "tarjeta_credito" &&
            tarjetaId !== null,
          );

        await updateDoc(
          getUserDocument(
            uid,
            "gastos",
            movimientoActual.id,
          ),
          {
            concepto:
              cambios.concepto.trim(),

            monto:
              cambios.monto,

            categoria:
              cambios.categoria,

            categoriaTarjetaId:
              cambios
                .categoriaTarjetaId
                .trim(),

            categoriaTarjetaNombre:
              cambios
                .categoriaTarjetaNombre
                .trim(),

            comentario:
              cambios
                .comentario
                .trim(),

            fecha:
              convertirFechaInputAISO(
                cambios.fecha,
              ),

            metodoPago,

            tarjetaId,

            estadoTarjeta,

            actualizadoEn:
              serverTimestamp(),
          },
        );
      } else {
        const tarjetaId =
          cambios.tarjetaId ??
          null;

        const estadoTarjeta =
          normalizarEstadoTarjeta(
            cambios.estadoTarjeta,
            true,
          );

        const estadoBanco = cambios.estadoBanco ?? (movimientoActual.tipo === "pago"
          ? normalizarEstadoBanco(movimientoActual) : normalizarEstadoBanco(cambios));
        const fechaLiquidacionBanco = estadoBanco === "completado"
          ? cambios.fechaLiquidacionBanco ?? (movimientoActual.tipo === "pago" ? movimientoActual.fechaLiquidacionBanco : null) ?? cambios.fecha.slice(0, 10)
          : null;

        await updateDoc(
          getUserDocument(
            uid,
            "pagosTarjeta",
            movimientoActual.id,
          ),
          {
            origenFondos: validarOrigenFondosPago(
              cambios.origenFondos === undefined
                ? (movimientoActual.tipo === "pago" ? movimientoActual.origenFondos : undefined)
                : cambios.origenFondos,
            ),

            estadoBanco,
            fechaLiquidacionBanco,

            concepto:
              cambios.concepto.trim(),

            tarjeta:
              cambios.concepto.trim(),

            monto:
              cambios.monto,

            categoria:
              cambios.categoria,

            fecha:
              convertirFechaInputAISO(
                cambios.fecha,
              ),

            tarjetaId,

            estadoTarjeta,

            referencia:
              cambios.referencia
                ?.trim() ??
              "",

            notas:
              cambios.notas
                ?.trim() ??
              "",

            actualizadoEn:
              serverTimestamp(),
          },
        );
      }

      try {
        if (
          PUSH_EVALUATION_ENABLED
        ) {
          await evaluarAlertasPush();
        }
      } catch (pushError) {
        console.error(
          "El movimiento se actualizó, pero no se pudieron evaluar las alertas push.",
          pushError,
        );

        setError(
          "El movimiento se actualizó, pero no se pudieron evaluar las alertas push.",
        );
      }

      return true;
    } catch (actualizarError) {
      console.error(
        actualizarError,
      );

      setError(
        "No se pudo actualizar el movimiento.",
      );

      return false;
    } finally {
      setActualizandoMovimientoId(
        null,
      );

      setGuardandoMovimiento(false);
    }
  };

  /**
   * ============================================================
   * 2B.2C — ACTUALIZAR PAGO FIJO
   * ============================================================
   */
  const actualizarPagoFijo = async (
    pagoActual: PagoFijo,
    cambios: NuevoPagoFijo,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para actualizar el pago fijo.",
      );

      return false;
    }

    const tarjetaId =
      cambios.metodo ===
        "tarjeta"
        ? normalizarTarjetaId(
          cambios.tarjetaId ??
          cambios.compromiso
            .tarjetaId,
        )
        : null;

    if (
      cambios.metodo ===
      "tarjeta" &&
      !tarjetaId
    ) {
      setError(
        "Este gasto fijo está marcado como pago con tarjeta, pero no tiene una tarjeta configurada.",
      );

      return false;
    }

    setActualizandoPagoFijoId(
      pagoActual.id,
    );

    setError(null);

    try {
      /**
       * Un pago fijo realizado con tarjeta se considera
       * contabilizado inmediatamente.
       *
       * No existe estado "pendiente" para PagoFijo.
       */
      const estadoTarjeta =
        cambios.metodo === "tarjeta" &&
          tarjetaId !== null
          ? "contabilizada"
          : null;

      await updateDoc(
        getUserDocument(
          uid,
          "pagosFijos",
          pagoActual.id,
        ),
        {
          compromisoId:
            cambios.compromiso.id,

          descripcion:
            cambios.compromiso
              .descripcion,

          monto:
            cambios.monto,

          fecha:
            convertirFechaInputAISO(
              cambios.fecha,
            ),

          metodo:
            cambios.metodo,

          periodicidad:
            cambios.periodicidad,

          quincena:
            obtenerQuincena(
              new Date(
                `${cambios.fecha}T12:00:00`,
              ),
            ),

          periodo:
            cambios.fecha.slice(
              0,
              7,
            ),

          tarjetaId,

          estadoTarjeta,

          referencia:
            cambios.referencia.trim(),

          notas:
            cambios.notas.trim(),

          actualizadoEn:
            serverTimestamp(),
        },
      );

      return true;
    } catch (actualizarError) {
      console.error(
        actualizarError,
      );

      setError(
        "No se pudo actualizar el pago fijo.",
      );

      return false;
    } finally {
      setActualizandoPagoFijoId(
        null,
      );
    }
  };

  const confirmarMovimiento = async (movimiento: Movimiento): Promise<boolean> => {
    if (!uid || auth.currentUser?.uid !== uid) {
      setError("No existe un usuario autorizado para contabilizar el movimiento.");
      return false;
    }
    if (confirmacionEnCurso.current || actualizandoMovimientoId || guardandoMovimiento || eliminandoMovimientoId) return false;
    if (!esMovimientoTarjetaPendiente(movimiento)) return false;
    confirmacionEnCurso.current = true;
    setConfirmandoMovimientoId(`${movimiento.tipo}-${movimiento.id}`);
    setError(null);
    try {
      const cambiado = await contabilizarTransaccionTarjeta(getUserDocument(uid,
        movimiento.tipo === "gasto" ? "gastos" : "pagosTarjeta", movimiento.id));
      if (cambiado && auth.currentUser?.uid === uid) {
        try { if (PUSH_EVALUATION_ENABLED) await evaluarAlertasPush(); }
        catch {
          setError("El movimiento se contabilizó, pero no se pudieron evaluar las alertas push.");
        }
      }
      return true;
    } catch (cause) {
      if (auth.currentUser?.uid === uid) {
        const denegado = cause && typeof cause === "object" && "code" in cause && cause.code === "permission-denied";
        setError(denegado ? "No se pudo contabilizar el movimiento. Comprueba el acceso y los datos e intenta nuevamente."
          : cause instanceof Error ? cause.message : "No se pudo contabilizar el movimiento. Intenta nuevamente.");
      }
      return false;
    } finally {
      confirmacionEnCurso.current = false;
      setConfirmandoMovimientoId(null);
    }
  };

  const eliminarMovimiento = async (movimiento: Movimiento) => {
    const idEliminacion = `${movimiento.tipo}-${movimiento.id}`;
    setEliminandoMovimientoId(idEliminacion);
    setError(null);

    try {
      const coleccion =
        movimiento.tipo === "gasto" ? "gastos" : "pagosTarjeta";

      if (!uid) {
        throw new Error(
          "No existe un usuario autorizado para eliminar el movimiento.",
        );
      }

      await enviarAPapelera(uid, coleccion, movimiento.id);

      try {
        if (PUSH_EVALUATION_ENABLED) {
          await evaluarAlertasPush();
        }
      } catch (pushError) {
        console.error(
          "El movimiento se eliminó, pero no se pudieron evaluar las alertas push.",
          pushError,
        );

        setError(
          "El movimiento se eliminó, pero no se pudieron evaluar las alertas push.",
        );
      }
    } catch (eliminarError) {
      console.error(eliminarError);
      setError(eliminarError instanceof Error ? eliminarError.message : "No se pudo eliminar el movimiento.");
    } finally {
      setEliminandoMovimientoId(null);
    }
  };

  const eliminarPagoFijo = async (
    pago: PagoFijo,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para eliminar el pago fijo.",
      );
      return false;
    }

    setEliminandoPagoFijoId(pago.id);
    setError(null);

    try {
      await enviarAPapelera(uid, "pagosFijos", pago.id);

      return true;
    } catch (eliminarError) {
      console.error(eliminarError);
      setError(eliminarError instanceof Error ? eliminarError.message : "No se pudo eliminar el pago fijo.");
      return false;
    } finally {
      setEliminandoPagoFijoId(null);
    }
  };

  const guardarLimites = async (
    nuevosLimites: LimitesVariables,
  ): Promise<boolean> => {
    if (!uid) {
      setError(
        "No existe un usuario autorizado para guardar los límites.",
      );
      return false;
    }

    const limitesValidados = normalizarLimites(nuevosLimites);

    setGuardandoLimites(true);
    setError(null);

    try {
      await setDoc(
        getUserConfigDocument(
          uid,
          "presupuestoFelo",
        ),
        {
          limites: limitesValidados,
          actualizadoEn: new Date().toISOString(),
        },
        { merge: true },
      );

      try {
        if (PUSH_EVALUATION_ENABLED) {
          await evaluarAlertasPush();
        }
      } catch (pushError) {
        console.error(
          "Los límites se guardaron, pero no se pudieron evaluar las alertas push.",
          pushError,
        );

        setError(
          "Los límites se guardaron, pero no se pudieron evaluar las alertas push.",
        );
      }

      return true;
    } catch (guardarError) {
      console.error(guardarError);
      setError("No se pudieron guardar los límites.");
      return false;
    } finally {
      setGuardandoLimites(false);
    }
  };

  return {
    uid,
    gastos,
    pagos,
    pagosFijos,
    limites,

    cargando:
      cargandoGastos ||
      cargandoPagos ||
      cargandoPagosFijos ||
      cargandoLimites,

    guardandoMovimiento,
    guardandoPagoFijo,
    guardandoLimites,

    actualizandoMovimientoId,
    confirmandoMovimientoId,
    actualizandoPagoFijoId,

    eliminandoMovimientoId,
    eliminandoPagoFijoId,

    error,

    limpiarError: () => setError(null),

    registrarMovimiento,
    registrarPagoFijo,

    actualizarMovimiento,
    confirmarMovimiento,
    actualizarPagoFijo,

    eliminarMovimiento,
    eliminarPagoFijo,

    guardarLimites,
  };
}
