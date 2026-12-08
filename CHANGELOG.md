# Changelog verificado

Hitos comprobados mediante el historial Git y el árbol en `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. Las fechas son las registradas por Git (`git log --date=short`); no son fechas de despliegue. No se asignan versiones retrospectivas ni se afirma que las funciones estén libres de defectos. El inventario y las limitaciones están en [ROADMAP.md](ROADMAP.md).

## Sin publicar — TASK-003

- F-01: las compras de tarjeta pendientes permanecen guardadas y visibles, pero ya no aumentan la reserva bancaria, el comprometido ni reducen el disponible real. La deuda contabilizada sigue reservándose según sus ventanas de pago.
- Definición compartida de transacción contabilizada y protección de la línea cronológica oficial de compras; históricos sin estado mantienen compatibilidad. Pendientes/proyecciones conservan sus importes separados.
- Texto del formulario corregido para explicar la reserva; sin nuevas funciones de UI. Sin cambios a persistencia, historial atómico, reglas, datos o consumo del presupuesto variable.
- Regresiones para ejemplos A/B, ventanas, cobertura principal/adicional, edición/contabilización, eliminación/restauración, múltiples tarjetas, pagos fijos, crédito a favor, recalibración, ahorro y déficits. F-02 y F-03 permanecen abiertos.
- Validación: cero diagnósticos TypeScript, 417 pruebas unitarias (+20), 435 de emulador (+2), ESLint, build y diff correctos. No requiere publicación Firebase.

## Sin publicar — TASK-002

- Reproducción de los 44 diagnósticos TypeScript en cinco archivos de pruebas y corrección de sus causas: captura del resultado de un hook React, tablas de parámetros de exportación, instancia Firestore modular y fixture incompleto de una prueba negativa.
- Nuevo comando `npm run typecheck` (`tsc --noEmit`) que incluye las pruebas y conserva la configuración estricta.
- Validación: cero diagnósticos TypeScript, 397 pruebas unitarias y 433 de emulador, ESLint y build correctos; sin reducción de pruebas.
- Resolución de F-04 del roadmap; los demás hallazgos siguen abiertos. Sin cambios en código de producción, aserciones, reglas, dependencias ni comportamiento financiero. Pendiente de autorización para commit/push.

## Sin publicar — TASK-001

- Auditoría del baseline, inventario con evidencias y roadmap priorizado.
- Sincronización de AGENTS y README; requisito de rama dedicada antes de funcionalidades, correcciones o refactorizaciones sustanciales.
- Solo documentación; sin cambios de comportamiento, datos o reglas. Pendiente de autorización para commit/push.

## 2026-11-03

| Commit | Hito comprobado | Implementación relacionada |
| --- | --- | --- |
| `6dab6c7` | Historial financiero atómico e inmutabilidad de entradas frente al cliente. | `src/lib/history/`, `ChangeHistory.tsx`, reglas y pruebas; no obliga a todos los clientes/scripts a generar eventos. |
| `65d56dd` | Metas de ahorro y reserva del apartado en disponible. | `savings-goals.ts`, `useSavingsGoals.ts`, `SavingsGoals.tsx`, reglas y pruebas. |
| `43ac7fe` | Exportación CSV de movimientos y resumen calendario. | `src/lib/export/`, API y componente de exportación. |
| `b922dd4` | Papelera persistente y deshacer eliminaciones. | `src/lib/movement-trash/`, API y `MovementTrash.tsx`. |
| `b625607` | Proyección bancaria hasta el próximo cobro. | `cash-flow-projection.ts`, `CashFlowProjection.tsx`. |
| `87cbf89` | Aprobación explícita antes de publicar Firebase. | `AGENTS.md`, flujo de publicación. |
| `38a9ab1` | Conciliación bancaria y revisión de movimientos. | `reconciliation.ts`, `BankReconciliation.tsx`. |
| `6f66616` | Comida/gas vuelven a quincenas calendario. | `budget-periods.ts`, carry-over y tests de calendario. Sustituye la asignación por ciclos de 14 días del commit `50bf8d0`; los ingresos conservan sus ciclos. |

## 2026-10-31

- `73ae71d`: pagos a tarjeta con origen externo; campo y normalización en `payment-origin.ts`, formulario, reglas y pruebas. La reserva de pagos externos pendientes requiere revisión.
- `50bf8d0`: asignación de comida/gas a ciclos de 14 días; fue sustituida por `6f66616`, no representa el comportamiento vigente de esas categorías.

## 2026-10-30

- `a2b53ee`: script `deploy:rules` en `package.json`.
- `b522c30`: separación de cálculos financieros, acceso a datos y entrega push en módulos.
- `596b9af`: consultas bancarias acotadas e historial de ingresos bajo demanda.
- `cf21a10`: validación de fechas calendario/ISO en reglas.
- `e55bffb`: recalibración de cuenta mediante transacción; cobertura en `expense-account-consistency.test.ts`.
- `9cb1967`: mantenimiento financiero, diagnóstico de acceso, lint y documentación; no se infiere un nuevo hito de producto a partir del mensaje agregado.

## 2026-10-09

- `1fccf9a`: cobertura de regresión financiera.
- `e96539f`: pagos fijos cargados a tarjeta se contabilizan inmediatamente.
- `7998c31` y `aec0f29`: edición de movimientos/pagos fijos y estados de transacciones; implementación actual en `useBudgetData.ts`, formularios e historial. La función de pendientes permanece parcial según el roadmap.

El historial anterior contiene otros cambios; este documento no intenta reconstruir fechas de lanzamiento de autenticación, aislamiento, categorías o notificaciones sin una revisión histórica específica.
