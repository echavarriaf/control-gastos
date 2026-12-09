"use client";

/*
 * Nombre: Controlador principal del presupuesto
 * Ruta: src/hooks/useBudgetDashboard.ts
 * Autor: Felix Echavarria
 * Fecha: 2026-08-04
 *
 * Descripción:
 * Reúne los hooks de datos, periodos, ingresos, gastos fijos,
 * tarjetas, categorías de tarjeta y notificaciones.
 *
 * También centraliza el estado de los modales y el flujo seguro
 * de confirmación para eliminar pagos fijos.
 */

import {
  useCallback,
  useState,
} from "react";

import {
  useBudgetData,
} from "@/hooks/useBudgetData";

import {
  useBudgetPeriod,
} from "@/hooks/useBudgetPeriod";

import {
  useBudgetSummary,
} from "@/hooks/useBudgetSummary";

import {
  useBudgetVisualAlerts,
} from "@/hooks/useBudgetVisualAlerts";

import {
  useCardCategories,
} from "@/hooks/useCardCategories";

import {
  useCreditCards,
} from "@/hooks/useCreditCards";

import {
  useCreditCardSummaries,
} from "@/hooks/useCreditCardSummaries";

import {
  useFixedCommitments,
} from "@/hooks/useFixedCommitments";

import {
  useIncomeData,
} from "@/hooks/useIncomeData";

import {
  useIncomeTransactions,
} from "@/hooks/useIncomeTransactions";

import {
  usePushNotifications,
} from "@/hooks/usePushNotifications";

import type {
  CicloPago,
  CompromisoFijo,
  Ingreso,
  Movimiento,
  PagoFijo,
  Vista,
} from "@/lib/budget/types";

import { useExpenseAccount } from "@/hooks/useExpenseAccount";
import { useFinancialDate } from "@/hooks/useFinancialDate";
import { useInstallmentPlans } from "./useInstallmentPlans";
import { useSavingsGoals } from "@/hooks/useSavingsGoals";

/**
 * Controlador principal de la pantalla del presupuesto.
 */
export function useBudgetDashboard() {
  /**
   * ============================================================
   * FUENTES DE DATOS
   * ============================================================
   */

  const income = useIncomeData();
  const period = useBudgetPeriod();

  const account = useExpenseAccount();
  const savingsGoals = useSavingsGoals();
  const installmentPlans = useInstallmentPlans();

  const budget =
    useBudgetData();

  const fixedCommitments =
    useFixedCommitments();

  const creditCards =
    useCreditCards();

  /**
   * Categorías configurables para compras con tarjeta.
   *
   * La colección correspondiente es:
   *
   * users/{uid}/categoriasTarjeta
   *
   * El hook garantiza las categorías base:
   *
   * - Supermercado
   * - Gas
   * - Otro
   */
  const cardCategories =
    useCardCategories();

  /**
   * Calcula el saldo actual de cada tarjeta utilizando:
   *
   * - saldo inicial;
   * - compras;
   * - pagos.
   */
  const creditCardSummaries =
    useCreditCardSummaries({
      planes: installmentPlans.planes,
      tarjetas:
        creditCards.tarjetas,

      gastos:
        budget.gastos,

      /**
     * 2B.2
     *
     * Los pagos fijos realizados con tarjeta
     * también generan deuda de tarjeta.
     */
      pagosFijos:
        budget.pagosFijos,

      pagos:
        budget.pagos,
    });

  const push =
    usePushNotifications();

  /**
   * ============================================================
   * NAVEGACIÓN PRINCIPAL
   * ============================================================
   */

  const [
    view,
    setView,
  ] =
    useState<Vista>(
      "fijos",
    );

  /**
   * ============================================================
   * MODALES DE CONFIGURACIÓN
   * ============================================================
   */

  const [
    budgetSettingsOpen,
    setBudgetSettingsOpen,
  ] =
    useState(
      false,
    );

  const [
    incomeSettingsOpen,
    setIncomeSettingsOpen,
  ] =
    useState(
      false,
    );

  const [
    fixedCommitmentsOpen,
    setFixedCommitmentsOpen,
  ] =
    useState(
      false,
    );

  /**
   * Historial centralizado de pagos fijos.
   */
  const [
    fixedPaymentsHistoryOpen,
    setFixedPaymentsHistoryOpen,
  ] =
    useState(
      false,
    );

  /**
   * Administrador de tarjetas.
   */
  const [
    creditCardsOpen,
    setCreditCardsOpen,
  ] =
    useState(
      false,
    );

  /**
   * ============================================================
   * SELECCIONES
   * ============================================================
   */

  const [
    selectedFixedCommitment,
    setSelectedFixedCommitment,
  ] =
    useState<CompromisoFijo | null>(
      null,
    );

    /**
 * ============================================================
 * 2B.2D.4 — PAGO FIJO EN EDICIÓN
 * ============================================================
 */
const [
  selectedFixedPayment,
  setSelectedFixedPayment,
] =
  useState<PagoFijo | null>(
    null,
  );

    /**
 * ============================================================
 * 2B.2D — MOVIMIENTO EN EDICIÓN
 * ============================================================
 */
const [
  selectedMovement,
  setSelectedMovement,
] =
  useState<Movimiento | null>(
    null,
  );

  const [
    selectedIncomeCycle,
    setSelectedIncomeCycle,
  ] =
    useState<CicloPago | null>(
      null,
    );

  const fechaProyeccion = useFinancialDate();
  const incomeTransactions =
    useIncomeTransactions({
      modo: "cuenta",
      fechaSaldoInicial: account.cuenta?.fechaSaldoInicial ?? null,
      cicloActualId: income.cicloActual?.id ?? null,
      cicloSeleccionadoId: selectedIncomeCycle?.id ?? null,
      proximoCicloId: income.proximoCiclo?.id ?? null,
      inicioProyeccion: fechaProyeccion,
      finProyeccion: income.proximoCiclo?.fechaPagoProgramada ?? null,
    });

  /**
   * ============================================================
   * ELIMINACIÓN SEGURA DE PAGOS FIJOS
   * ============================================================
   *
   * No utilizamos window.confirm().
   *
   * Flujo:
   *
   * FixedPaymentsSection
   *      ↓
   * solicitarEliminarPagoFijo(pago)
   *      ↓
   * pagoFijoPendienteEliminar
   *      ↓
   * BudgetModals / ConfirmDialog
   *      ↓
   * confirmarEliminarPagoFijo()
   *      ↓
   * budget.eliminarPagoFijo(pago)
   */

  const [
    pagoFijoPendienteEliminar,
    setPagoFijoPendienteEliminar,
  ] =
    useState<PagoFijo | null>(
      null,
    );

  /**
   * Abre la confirmación de eliminación.
   *
   * Todavía NO toca Firestore.
   */
  const solicitarEliminarPagoFijo =
    useCallback(
      (
        pago:
          PagoFijo,
      ) => {
        setPagoFijoPendienteEliminar(
          pago,
        );
      },
      [],
    );

  /**
   * Cancela la operación y cierra el diálogo.
   */
  const cancelarEliminarPagoFijo =
    useCallback(
      () => {
        setPagoFijoPendienteEliminar(
          null,
        );
      },
      [],
    );

  /**
   * Ejecuta realmente la eliminación después de que
   * el usuario haya confirmado desde ConfirmDialog.
   *
   * IMPORTANTE:
   * ConfirmDialog espera una función cuyo retorno sea
   * void o Promise<void>.
   *
   * useBudgetData.eliminarPagoFijo() sí devuelve boolean,
   * pero ese valor se utiliza únicamente de forma interna
   * para decidir si cerramos el diálogo.
   */
  const confirmarEliminarPagoFijo =
    useCallback(
      async (): Promise<void> => {
        if (
          !pagoFijoPendienteEliminar
        ) {
          return;
        }

        const eliminado =
          await budget
            .eliminarPagoFijo(
              pagoFijoPendienteEliminar,
            );

        if (
          eliminado
        ) {
          setPagoFijoPendienteEliminar(
            null,
          );
        }
      },
      [
        budget,
        pagoFijoPendienteEliminar,
      ],
    );

  /**
   * ============================================================
   * RESUMEN FINANCIERO
   * ============================================================
   */

  const summary =
    useBudgetSummary({
      gastos:
        budget.gastos,

      pagos:
        budget.pagos,

      pagosFijos:
        budget.pagosFijos,

      compromisosFijos:
        fixedCommitments
          .compromisosActivos,

      limites:
        budget.limites,

      mesSeleccionado:
        period.mesSeleccionado,

      quincenaSeleccionada:
        period
          .quincenaSeleccionada,

      periodoActual:
        period.periodoActual,
    });

  /**
   * ============================================================
   * ALERTAS VISUALES
   * ============================================================
   */

  const visualAlerts =
    useBudgetVisualAlerts({
      resumenCategorias:
        summary.resumenCategorias,

      limites:
        budget.limites,

      quincenaSeleccionada:
        period
          .quincenaSeleccionada,
    });

  /**
   * ============================================================
   * INGRESO DEL CICLO ACTUAL
   * ============================================================
   */

  const currentCycleIncome:
    Ingreso | null =
    income.cicloActual
      ? incomeTransactions
        .ingresosPorCiclo
        .get(
          income.cicloActual.id,
        ) ??
      null
      : null;

  /**
   * Ingreso correspondiente al ciclo abierto en el modal.
   */
  const selectedCycleIncome:
    Ingreso | null =
    selectedIncomeCycle
      ? incomeTransactions
        .ingresosPorCiclo
        .get(
          selectedIncomeCycle.id,
        ) ??
      null
      : null;

  /**
   * ============================================================
   * ERRORES
   * ============================================================
   */

  const feedbackError =
    budget.error ??
    fixedCommitments.error ??
    creditCards.error ??
    cardCategories.error ??
    income.error ??
    incomeTransactions.error;

  const clearErrors =
    useCallback(
      () => {
        budget
          .limpiarError();

        fixedCommitments
          .limpiarError();

        creditCards
          .limpiarError();

        cardCategories
          .limpiarError();

        income
          .limpiarError();

        incomeTransactions
          .limpiarError();
      },
      [
        budget,
        fixedCommitments,
        creditCards,
        cardCategories,
        income,
        incomeTransactions,
      ],
    );

  /**
   * ============================================================
   * INGRESOS
   * ============================================================
   */

  const openCurrentIncomeReceipt =
    useCallback(
      () => {
        if (
          income.cicloActual
        ) {
          setSelectedIncomeCycle(
            income.cicloActual,
          );
        }
      },
      [
        income.cicloActual,
      ],
    );

  const closeIncomeReceipt =
    useCallback(
      () => {
        setSelectedIncomeCycle(
          null,
        );

        incomeTransactions
          .limpiarError();
      },
      [
        incomeTransactions,
      ],
    );

  /**
   * ============================================================
   * API DEL CONTROLADOR
   * ============================================================
   */

  return {
    /**
     * Datos.
     */
    period,
    account,
    savingsGoals,
    installmentPlans,
    budget,
    fixedCommitments,

    /**
     * Tarjetas.
     */
    creditCards,
    cardCategories,
    creditCardSummaries,

    /**
     * Resúmenes.
     */
    summary,

    /**
     * Ingresos.
     */
    income,
    incomeTransactions,

    /**
     * Notificaciones.
     */
    push,

    /**
     * Alertas.
     */
    visualAlerts,

    /**
     * Error combinado.
     */
    feedbackError,

    /**
     * Datos derivados de ingresos.
     */
    currentCycleIncome,
    selectedCycleIncome,

    /**
     * ========================================================
     * ESTADO DE INTERFAZ
     * ========================================================
     */
    ui: {
      view,

      budgetSettingsOpen,

      incomeSettingsOpen,

      fixedCommitmentsOpen,

      fixedPaymentsHistoryOpen,

      creditCardsOpen,

      selectedFixedCommitment,

      selectedFixedPayment,

      selectedIncomeCycle,
      selectedMovement,

      /**
       * Pago mostrado actualmente en ConfirmDialog.
       */
      pagoFijoPendienteEliminar,
    },

    /**
     * ========================================================
     * ACCIONES
     * ========================================================
     */
    actions: {
      setView,

      clearErrors,

      /**
 * ========================================================
 * 2B.2D — EDICIÓN DE MOVIMIENTOS
 * ========================================================
 */
startEditingMovement:
  (
    movimiento:
      Movimiento,
  ) => {
    setSelectedMovement(
      movimiento,
    );

    setView(
      "movimientos",
    );
  },

cancelEditingMovement:
  () =>
    setSelectedMovement(
      null,
    ),

      /**
       * Presupuesto.
       */
      openBudgetSettings:
        () =>
          setBudgetSettingsOpen(
            true,
          ),

      closeBudgetSettings:
        () =>
          setBudgetSettingsOpen(
            false,
          ),

      /**
       * Ingreso.
       */
      openIncomeSettings:
        () =>
          setIncomeSettingsOpen(
            true,
          ),

      closeIncomeSettings:
        () =>
          setIncomeSettingsOpen(
            false,
          ),

      /**
       * Compromisos fijos.
       */
      openFixedCommitments:
        () =>
          setFixedCommitmentsOpen(
            true,
          ),

      closeFixedCommitments:
        () =>
          setFixedCommitmentsOpen(
            false,
          ),

      /**
       * Historial de pagos fijos.
       */
      openFixedPaymentsHistory:
        () =>
          setFixedPaymentsHistoryOpen(
            true,
          ),

      closeFixedPaymentsHistory:
        () =>
          setFixedPaymentsHistoryOpen(
            false,
          ),

      /**
       * Tarjetas.
       */
      openCreditCards:
        () =>
          setCreditCardsOpen(
            true,
          ),

      closeCreditCards:
        () =>
          setCreditCardsOpen(
            false,
          ),

      /**
 * Registrar un pago fijo nuevo.
 *
 * Limpiamos cualquier pago histórico seleccionado para
 * garantizar que FixedPaymentModal abra en modo registro.
 */
openFixedPayment:
  (
    compromiso:
      CompromisoFijo,
  ) => {
    setSelectedFixedPayment(
      null,
    );

    setSelectedFixedCommitment(
      compromiso,
    );
  },

/**
 * Editar un pago fijo existente.
 *
 * Conservamos el PagoFijo exacto y buscamos también su
 * compromiso porque FixedPaymentModal necesita ambos datos.
 */
startEditingFixedPayment:
  (
    pago:
      PagoFijo,
  ) => {
    const compromiso =
      fixedCommitments.compromisos.find(
        (item) =>
          item.id ===
          pago.compromisoId,
      ) ?? null;

    if (
      !compromiso
    ) {
      return;
    }

    setSelectedFixedPayment(
      pago,
    );

    setSelectedFixedCommitment(
      compromiso,
    );

    /**
     * Cerramos el historial para que el modal de edición
     * quede visible sin dos overlays superpuestos.
     */
    setFixedPaymentsHistoryOpen(
      false,
    );
  },

/**
 * Cierra tanto registro como edición.
 */
closeFixedPayment:
  () => {
    setSelectedFixedCommitment(
      null,
    );

    setSelectedFixedPayment(
      null,
    );
  },

cancelEditingFixedPayment:
  () => {
    setSelectedFixedPayment(
      null,
    );

    setSelectedFixedCommitment(
      null,
    );
  },

      /**
       * Eliminar pago fijo.
       */
      solicitarEliminarPagoFijo,

      cancelarEliminarPagoFijo,

      confirmarEliminarPagoFijo,

      /**
       * Ingresos.
       */
      openCurrentIncomeReceipt,

      closeIncomeReceipt,
    },
  };
}

export type BudgetDashboardController =
  ReturnType<
    typeof useBudgetDashboard
  >;
