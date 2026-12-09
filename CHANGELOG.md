# Changelog verificado

Hitos comprobados mediante el historial Git y el árbol en `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. Las fechas son las registradas por Git (`git log --date=short`); no son fechas de despliegue. No se asignan versiones retrospectivas ni se afirma que las funciones estén libres de defectos. El inventario y las limitaciones están en [ROADMAP.md](ROADMAP.md).

El estado operativo y las publicaciones se consultan en [TASKS.md](TASKS.md). Este documento registra hitos; un resultado de validación no acredita por sí solo commit, push ni publicación Firebase.

## Hito Git — TASK-013 (`319651d`)

- Calendario compartido en formularios financieros, filtros y planes de cuotas, con mes/año/Hoy, entrada manual, foco/teclado y presentación adaptable. Fechas locales, restricciones y persistencia financiera conservadas.
- Cobertura de calendario en Chromium/Firefox/WebKit y viewport móvil; CI ampliada a esos motores. [Estado y evidencia](TASKS.md#task-013), implementación y cierre publicados/verificados. CI alojada run6 success, consultada una sola vez al reanudar TASK-014; sin despliegues. TASK-PUB-007 pendiente.

## Implementación validada localmente — TASK-014 (Git pendiente)

- Informe de lectura **Historial de arrastres** con excedentes/déficits generados diferenciados de los arrastres del motor reconstruidos por categoría y período. No altera el cálculo financiero vigente.
- Límites con cobertura auditada reconstruible, estimaciones opt-in separadas, resultados no disponibles y períodos abiertos etiquetados. No existe un registro persistido independiente que certifique las transferencias históricas; los movimientos conservados pueden cambiar resultados pasados.
- CSV, filtros y diseño móvil; API autenticada y de solo lectura. `npm test` 579, Firestore API emulada 7, E2E 19 en Chromium/Firefox/WebKit, lint/build/typecheck/diff correctos. Sin reglas, índices, dependencias ni cambios financieros.
- [Estado y limitaciones](TASKS.md#task-014). Git espera autorización para commit/push y registro de cierre. Firebase NOT_REQUIRED; TASK-PUB-007 y las aprobaciones Vercel/producción/main siguen independientes.

## Hito Git — TASK-012 (`cf75f7e`)

- Planes de cuotas con cuatro modelos, fotografía inicial de planes existentes, calendario del emisor y porciones de compras contabilizadas; asociación sin duplicar deuda ni fabricar pagos históricos.
- Distribución de pagos explícita, cargos reales separados de estimaciones, anticipos/liquidación y correcciones auditados; reservas a cinco días y proyecciones sin duplicados. Disponible no verificado ante inconsistencias.
- [Decisiones y contrato](docs/TASK-012-DECISIONS.md); [validación y estado Git](TASKS.md#task-012). Implementación publicada y hash remoto verificado; cierre documental bajo la misma autorización. CI alojada queued en consulta única; sin cambios de reglas/dependencias ni despliegues. TASK-PUB-007 pendiente.

## Hito documental — TASK-MGMT-001

- Registro persistente TASKS con diez tareas de desarrollo, sus dependencias y esta tarea de gestión; hallazgos enlazados a los IDs existentes del roadmap.
- Instrucciones permanentes para leer el registro, preservar trabajo local, mantener estados/evidencia y trabajar en rama dedicada desde dependencias completadas. Modo continuo solicitado por el usuario: especificación técnica desde evidencia e implementación secuencial sin un prompt nuevo por tarea.
- Aprobación Git por tarea y por cualquier commit adicional para publicar el registro de finalización; Firebase independiente. Continuación automática después de resolver las decisiones de publicación y dejar el árbol listo; pausa ante rechazo Git, decisión material indeterminable, bloqueo no resoluble con seguridad, fin de tareas elegibles o pausa explícita.
- Seguimiento Git y Firebase independiente. Encabezados de TASK-001/TASK-002 corregidos a hitos con sus commits comprobados, sin duplicar estados operativos.
- Validación documental: IDs únicos, dependencias existentes/acíclicas, estados y referencias coherentes, enlaces locales válidos, invariantes financieros/aprobaciones preservados y archivos de aplicación/pruebas previos sin alteración. Sin cambios de producción ni publicación Firebase.

## Hito Git — TASK-003 (`a7acf95`)

- F-01: las compras de tarjeta pendientes permanecen guardadas y visibles, pero ya no aumentan la reserva bancaria, el comprometido ni reducen el disponible real. La deuda contabilizada sigue reservándose según sus ventanas de pago.
- Definición compartida de transacción contabilizada y protección de la línea cronológica oficial de compras; históricos sin estado mantienen compatibilidad. Pendientes/proyecciones conservan sus importes separados.
- Texto del formulario corregido para explicar la reserva; sin nuevas funciones de UI. Sin cambios a persistencia, historial atómico, reglas, datos o consumo del presupuesto variable.
- Regresiones para ejemplos A/B, ventanas, cobertura principal/adicional, edición/contabilización, eliminación/restauración, múltiples tarjetas, pagos fijos, crédito a favor, recalibración, ahorro y déficits. F-02 y F-03 permanecen abiertos.
- Validación: cero diagnósticos TypeScript, 417 pruebas unitarias (+20), 435 de emulador (+2), ESLint, build y diff correctos. No requiere publicación Firebase.
- Commit `a7acf956b0d8d26cc1a8b002548f6cdf330e8efc` publicado y comprobado en `origin/fix/pending-card-reservations`; gestión TASK-MGMT-001 separada. La incidencia de duplicados generados en `.next/types` permanece pendiente de investigación, sin cambios de configuración para ocultarla.

## Hito Git — TASK-002 (`9bce734`)

- Reproducción de los 44 diagnósticos TypeScript en cinco archivos de pruebas y corrección de sus causas: captura del resultado de un hook React, tablas de parámetros de exportación, instancia Firestore modular y fixture incompleto de una prueba negativa.
- Nuevo comando `npm run typecheck` (`tsc --noEmit`) que incluye las pruebas y conserva la configuración estricta.
- Validación: cero diagnósticos TypeScript, 397 pruebas unitarias y 433 de emulador, ESLint y build correctos; sin reducción de pruebas.
- Resolución de F-04 del roadmap; los demás hallazgos siguen abiertos. Sin cambios en código de producción, aserciones, reglas, dependencias ni comportamiento financiero. Commit `9bce734565dc659fd1b7367ef87b9bb35e0a85b9`, comprobado en Git y en `origin/fix/typescript-test-baseline`.

## Hito Git — TASK-001 (`ef14d11`)

- Auditoría del baseline, inventario con evidencias y roadmap priorizado.
- Sincronización de AGENTS y README; requisito de rama dedicada antes de funcionalidades, correcciones o refactorizaciones sustanciales.
- Solo documentación; sin cambios de comportamiento, datos o reglas. Commit `ef14d11d683cbbc12dde74cd1b6114b51693ec5e`, ancestro de `9bce734` en la rama remota verificada `fix/typescript-test-baseline`.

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

## TASK-004 — reserva por origen de pagos pendientes

- Reserva bancaria considera solo pagos pendientes operativos; totales pendientes/proyectados conservan pagos externos. Deuda contabilizada sigue las ventanas existentes. Seis regresiones nuevas y corrección del test que preservaba F-02 durante TASK-003.
- Nueva política autorizada: aprobación de implementación Git incluye seguimiento documental de cierre limitado a esa tarea; Firebase y merge a main independientes.

Validación TASK-004: 423 unitarias, 435 Firestore, cero diagnósticos TypeScript, ESLint/build/diff correctos; publicación Git pendiente de aprobación y Firebase no requerida.

## TASK-005 — contabilidad oficial en datos push

- Las compras/pagos pendientes dejan de entrar en cálculos oficiales de alertas; históricos sin estado mantienen compatibilidad.
- Los pagos fijos con tarjeta generan cargos en la carga push, con ID y orden consistentes con el dominio. Entrega/deduplicación y consumo variable permanecen iguales.
- Nueve casos nuevos en emulador con mensajería simulada; sin publicación de recursos Firebase.

Validación TASK-005: 423 unitarias, 444 de emulador, cero diagnósticos TypeScript, ESLint/build/diff correctos. Pendiente de autorización Git.

## TASK-006 — pertenencia de tarjeta al editar pagos fijos

- Update reutiliza la misma comprobación de referencia privada de tarjeta que create; sin cambiar fórmulas, esquema o historial.
- Ocho regresiones de edición propias/ajenas/inexistentes, cambios de método, legacy, UID y creación inmutable. Registros históricos conservados; sin validación nueva de existencia del compromiso.
- Publicación Firebase pendiente de autorización, exclusivamente reglas de Firestore en el proyecto verificado.

Validación TASK-006: 423 unitarias, 452 Firestore (+8), TypeScript 0 tras repetir secuencialmente sin caché por incidencia local `.next`, ESLint/build/diff correctos. Git y Firebase pendientes de aprobaciones independientes.

## TASK-011 — estados independientes de pagos y retiros

- Separación del reconocimiento de la tarjeta y liquidación bancaria, con fecha propia para retiros completados y compatibilidad histórica sin migración.
- Deuda oficial/push siguen al emisor; efectivo sigue al banco. Reserva y proyección evitan exigir o descontar dos veces fondos enviados. Externos conservan su exclusión del efectivo operativo.
- Formulario e historial muestran ambos estados y permiten edición independiente; recalibración usa fecha bancaria y retiros completados. Se preservan IDs, creación, historial atómico y papelera/restauración.
- Esquema Firestore revisado con validación conjunta de estado/fecha bancaria y regresiones adversariales. No implica publicación Firebase; evidencia operativa de validación en TASKS.

Validación TASK-011: 455 pruebas unitarias (+32), 484 Firestore (+32), TypeScript 0, ESLint/build/diff correctos. No se eliminaron pruebas previas.

## TASK-007 — contrato verificable de auditoría financiera

- Creación/edición cliente guarda fuente, evento v1 y enlace por documento atómicamente. Reglas definitivas verifican evento nuevo, propietario/ruta, imágenes completas y commit; rechazan ausencia, falsificación, reutilización/duplicado y borrado financiero cliente. Historial inmutable y creación original preservada.
- Legacy adopta contrato al primer cambio sin migración masiva ni eventos inventados; estados de TASK-011 intactos. Categorías ahora auditadas con grupos acotados; operaciones excesivas rechazan sin escrituras parciales.
- Helper Admin único para mutación/evento/enlace de papelera, recuperación, recalibración y reparación de snapshots. Pruebas fuerzan fallo del evento y verifican rollback de fuente y enlace.
- Artefactos de transición/final con control de igualdad, versión servida sin caché y recarga voluntaria ante rechazos. No se modifican cálculos financieros, dependencias o datos de producción.
- Rollout coordinado documentado en `docs/AUDIT-ROLLOUT.md`, registrado como TASK-PUB-007 para integración/Vercel/clientes/activación independientes. No se afirma que la protección esté activa en producción ni frente a credenciales Admin directas. Resultados finales y publicaciones se registran en TASKS.

Validación local TASK-007 (2026-12-08): TypeScript0; 459 unitarias (+4), 513 Firestore (+29), ESLint/build/sincronización de reglas/diff correctos. Las 484 regresiones Firestore anteriores siguen ejecutándose para transición/legacy; la nueva suite definitiva comprueba el contrato obligatorio. Sin publicación Git/Firebase/Vercel de esta tarea ni activación productiva.

## TASK-008 — importes pendientes y deuda proyectada visibles

- Vista por tarjeta y agregado de compras pendientes, pagos pendientes en tarjeta y deuda proyectada, separadas de saldos/compras/pagos oficiales. Métricas visibles sin expandir detalles y etiquetas que distinguen proyección de efectivo/reservas.
- Pagos pendientes reflejan estado del emisor independientemente del banco. Crédito oficial separado; deuda proyectada conserva el cálculo existente por tarjeta, sin compensar créditos entre tarjetas. Carga/error oculta cifras parciales.
- Tres nuevos totales derivados redondeados; sin cambios en fórmulas de dominio, banco, ventanas, persistencia, reglas ni writes. Compatible con contrato v1; publicación de auditoría sigue separada en TASK-PUB-007.
- Seis regresiones de agregado y ocho de UI; expectativa de agregado vacío ampliada con campos nuevos, sin eliminar aserciones previas. Evidencia y resultados en TASKS.
- Recurrencia de copias idénticas `.next/types/* 2.ts` preservada con manifiesto fuera del repositorio antes de regenerar build. Causa pendiente; sin cambiar configuración para ocultarla.

Validación TASK-008: TypeScript0 tras preservar duplicados generados y regenerar build, 473 unitarias (+14), 513 Firestore (ambas fases sin reducción), ESLint/build/artefactos/diff correctos. Sin publicación Git/Firebase de esta tarea.

## 2026-12-09 — reanudación y registro TASK-012

- Reanudación explícita del modo continuo; Git remoto confirma TASK-007/cierre en `66f767f`, TASK-011/cierre en `123478d` y main en `6dab6c7`. TASK-008 permanece implementada localmente, sin commit ni rama remota; se conserva su parche sin reconstrucción.
- TASK-012 — Credit Card Installment Plans registrada como P1/PLANNED en TASKS y ROADMAP: cuatro modelos, múltiples planes, vinculación a principal existente sin duplicar deuda, costes estimados/reales, calendario/progreso, correcciones y pago anticipado. Decisiones financieras pendientes documentadas antes de implementar.
- Secuencia propuesta TASK-008 → TASK-009 → TASK-010 → TASK-012; dependencia de auditoría/estados independientes preservada. TASK-PUB-007 conserva su activación separada bajo AUDIT-ROLLOUT; ningún despliegue o merge realizado. Registro documental en rama dedicada con procedencia del parche previo, sin cambios de código de aplicación durante esta reanudación.
- Los registros anteriores de publicación pendiente son evidencia histórica de cada validación; el estado vigente y las comprobaciones de reanudación se mantienen en TASKS.

## TASK-009 — CI y pruebas integrales Chromium

- Workflow de GitHub Actions para PR/push: npm ci, checker de auditoría, lint, unitarias, emulador de ambas fases, build, TypeScript completo y E2E. Permisos de lectura y artefactos de fallo; sin publicación automática ni secretos reales.
- Playwright como única dependencia de desarrollo nueva (sin actualizar las existentes); runner reproducible sobre Auth/Firestore locales y Next, con proyecto demo/loopback protegidos. Sin login de prueba ni cambios a cálculos/reglas de producción.
- Cuatro recorridos de sesión/autorización/aislamiento, estados emisor-banco/externos, ahorro/recalibración y compra pendiente/posted/papelera; verifican fuentes, eventos y enlaces auditados, además de dinero visible. Nueve pruebas de guardas de aislamiento.
- Observación exploratoria de cierre de sesión al abrir otra pestaña con emulador documentada para investigación separada; no se afirma cobertura multipestaña, OAuth/FCM reales ni CI alojada. Evidencia y validación completa en TASKS. TASK-PUB-007 conserva activación independiente pendiente.

## 2026-12-09 — flujo optimizado y backlog registrado

- Política permanente en AGENTS §47 y operación en TASKS: reutilización de contexto/evidencia sin cambios, validación completa requerida, publicaciones y cierres bajo la misma aprobación, consultas CI acotadas y autorizaciones de despliegue independientes.
- TASK-013 P2/PLANNED registrada después de TASK-012; INV-001 separa la investigación multipestaña emulada, sin atribuir impacto productivo. Requisitos/evidencia enlazados en TASKS/ROADMAP, sin implementación.
- Pausa explícita después de publicaciones autorizadas; punto de reanudación TASK-010. TASK-PUB-007 y AUDIT-ROLLOUT preservados.

## TASK-010 — confirmación directa de movimientos pendientes

- El historial permite Contabilizar compras/pagos de tarjeta pendientes con progreso, bloqueo y reintento; conserva edición manual.
- Actualización parcial y auditoría atómicas sobre el documento vigente; idempotencia, creación/datos preservados y estado bancario independiente incluso en legacy. Sin cambios de fórmulas, reglas o recursos Firebase; evidencia y publicación en TASKS.
