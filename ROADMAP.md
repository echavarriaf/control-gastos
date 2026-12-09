# Presupuesto Felo — baseline y roadmap

Auditoría TASK-001 realizada el 2026-12-08 sobre `6dab6c7618cd1f7013985e8aafddc2cce11608bc` (`feat: add atomic financial change history with immutable records`). Fecha de auditoría tomada del entorno; las fechas de hitos se toman de Git.

Este documento mantiene hallazgos, riesgos, prioridades y evidencia histórica. El estado operativo actual, las dependencias, la elegibilidad y la publicación de cada tarea se mantienen exclusivamente en [TASKS.md](TASKS.md). «RESUELTO» en un hallazgo significa resolución técnica verificada, no que se haya hecho commit, push o despliegue.

## Alcance y estado de Git

- Inicio: `main`, árbol limpio; últimos 20 commits inspeccionados. `HEAD` coincide con el último commit facilitado. La referencia local `origin/main` coincidía; no se consultó GitHub para verificar cambios remotos posteriores.
- Rama documental creada antes de editar: `docs/project-baseline-audit`; no existía localmente. `HEAD` sigue en el commit de referencia hasta que se autorice un commit.
- No se modificaron código de producción, fórmulas, reglas, dependencias ni datos financieros. No se desplegó ni se accedió a datos de producción. Las pruebas usan datos sintéticos locales.
- Clasificación `IMPLEMENTED`: existe una ruta funcional comprobable en código y cobertura relacionada; no certifica despliegue, ausencia de defectos ni una prueba integral del navegador. `PARTIALLY IMPLEMENTED`: parte funciona, con brechas concretas. `REQUIRES REVIEW`: comportamiento existente con discrepancias materiales por resolver. `NOT IMPLEMENTED`: no se encontró implementación en el ámbito revisado.

## Arquitectura verificada

Next.js App Router 16.2.12, React 19.2.4, TypeScript estricto y Tailwind CSS 4, según `package.json`. Firebase cliente `^12.16.0` y Admin `^14.2.0` son rangos declarados, no una afirmación sobre todas las instalaciones. Next.js sirve páginas y API; Firebase Authentication con Google identifica al usuario; `allowedUsers/{uid}` determina autorización activa y rol. `accessRequests/{uid}` permite solicitar acceso y las rutas Admin gestionan aprobación/denegación.

Ruta principal: Firestore privado → hooks de suscripción/normalización → funciones de `src/lib/budget` → `useBudgetDashboard` → componentes. `useCreditCardSummaries` es ahora una envoltura React de `credit-cards/{summary,timeline,payment-coverage,aggregate}.ts`; `expense-account.ts` expone módulos de `expense-account/`. Persistencia auditada cliente en `src/lib/history/client-writes.ts`; eliminación/restauración y recalibración usan transacciones Admin y `src/lib/history/server.ts`.

Las colecciones financieras viven en `users/{uid}`. Los helpers de `src/lib/firestore/user-paths.ts` construyen referencias cliente; Admin deriva el UID del token en las API. Las reglas validan autorización, propiedad, esquemas explícitos y varias referencias. El documento raíz del usuario, las cuentas y la papelera no admiten escrituras cliente; las entradas del historial admiten creación validada y lectura propia, sin actualización/eliminación cliente. Los SDK Admin eluden reglas y dependen de las comprobaciones servidor.

Firebase: `firebase.json` configura solo `firestore.rules` y el emulador en `127.0.0.1:8080`; no hay `.firebaserc` ni archivo de índices versionado. `vercel.json` y el service worker contienen referencias explícitas a `control-gastos-f89e4`; esto no verifica el destino de un despliegue ni el estado publicado. Vercel programa push diariamente a las 12:00 UTC. Vitest tiene suites de dominio, hooks, componentes y pruebas de Firestore/transacciones; estas últimas se ejecutan en emulador y simulan mensajería.

## Inventario de funcionalidades

Las rutas y clasificaciones parten de TASK-001 y se actualizan con los hitos posteriores citados. Los apartados de validación conservan su fecha y alcance histórico; no acreditan producción. La reanudación del 2026-12-09 verifica Git y preserva TASK-008 local, sin nueva comprobación Firebase.

| Funcionalidad | Estado | Evidencia y límites |
| --- | --- | --- |
| Autenticación y autorización | IMPLEMENTED | `src/contexts/AuthContext.tsx`, `src/components/auth/AuthGate.tsx`, `src/lib/auth/admin-server.ts`, API `admin/users` y `admin/access-requests`; `AuthGate.test.tsx`, `firestore-access-requests-rules.test.ts`. Google y autorización activa separados. |
| Aislamiento multiusuario | IMPLEMENTED | `src/lib/firestore/user-paths.ts`, `firestore.rules` (`usuarioPropietarioAutorizado`, cierre por defecto), `firestore-rules.test.ts` y suites de consultas/reglas. No habilita acceso financiero transversal a administradores desde el cliente. |
| Ingresos y ciclos | IMPLEMENTED | `useIncomeData.ts`, `useIncomeTransactions.ts`, `src/lib/budget/pay-cycles.ts`, `income-config.ts`; `useIncomeTransactions.test.tsx`, `budget-periods.test.ts`. Ingresos recibidos/proyectados/cancelados y ciclos; predeterminados financieros en cero. |
| Compromisos fijos | IMPLEMENTED | `useFixedCommitments.ts`, `useBudgetData.ts`, `fixed-commitments.ts`, `expense-account/fixed-reserves.ts`; `useFixedCommitments.test.ts`, `expense-account.test.ts`. Reserva por quincena, parcial completo reservado y solapamiento por tarjeta. Ver F-05 para reglas de edición. |
| Gastos variables | IMPLEMENTED | `useBudgetData.ts`, `VariableMovementForm.tsx`, `VariableMovementsSection.tsx`, `useBudgetSummary.ts`; suites `calendar-budget`, `carry-over` y reglas financieras. |
| Categorías configurables | IMPLEMENTED | `useCardCategories.ts`, `card-categories.ts`, `CardCategoriesManager.tsx`, `firestore-card-categories-rules.test.ts`. Categorías de tarjeta configurables, vínculo opcional a comida/gas y comentario; no es un catálogo arbitrario de presupuestos variables. |
| Gestión de tarjetas | IMPLEMENTED | `useCreditCards.ts`, `CreditCardForm.tsx`, `CreditCardsModal.tsx`, `credit-cards/aggregate.ts`; `firestore-credit-cards-rules.test.ts`, `credit-card-aggregate.test.ts`. Configuración, saldo base, activación y parámetros. |
| Transacciones pendientes y contabilizadas | PARTIALLY IMPLEMENTED | `types.ts`, `budget-data-normalizers.ts`, `useBudgetData.ts`, `credit-cards/summary.ts`, formulario y badges; `useCreditCardSummaries.test.ts` y `.edge.test.ts`. Saldo oficial separado y cambio de estado mediante edición auditada del mismo ID. TASK-003 corrigió la reserva de compras pendientes (F-01), con pruebas en `pending-card-reservations.test.ts`. TASK-008 expone métricas visibles de pendientes/proyección por tarjeta y agregado. TASK-010 incorpora confirmación directa auditada del mismo documento; estado operativo en TASKS. |
| Ventanas de pago de tarjeta | IMPLEMENTED | `credit-card-payment-calendar.ts`, `credit-cards/payment-coverage.ts`, `summary.ts`; pruebas del calendario, cobertura y resúmenes. Ventana cinco días antes del corte, principal y adicional; TASK-005 alinea las entradas push y TASK-011 conserva estados independientes. La duplicación de cálculo F-08 sigue pendiente. |
| Pagos desde cuentas externas | PARTIALLY IMPLEMENTED | `payment-origin.ts`, formulario, `expense-account/summary.ts`, API de recalibración, exportación; `payment-origin.test.ts`, reglas y formulario. Contabilizados reducen deuda sin egreso operativo; TASK-004 excluye externos pendientes de reserva y TASK-011 conserva esa exclusión con estados independientes. No administra saldo externo. |
| Cuenta bancaria operativa | IMPLEMENTED | `useExpenseAccount.ts`, `expense-account/{summary,ledger,utils}.ts`, `ExpenseAccountCard.tsx`; `expense-account.test.ts`. Efectivo separado de deuda, movimientos manuales y ledger. |
| Recalibración bancaria | IMPLEMENTED | `src/app/api/account/expense/route.ts`, `reconciliation.ts`, `BankReconciliation.tsx`; `expense-account-consistency.test.ts`, `reconciliation.test.ts`. Fotografía transaccional con IDs incluidos; conciliación visual temporal, no un archivo persistido de conciliaciones. |
| Dinero disponible real | REQUIRES REVIEW | `expense-account/summary.ts`, `fixed-reserves.ts`, conexión de resúmenes en `BudgetDashboard.tsx`; `expense-account.test.ts`, `savings-goals.test.ts`, `pending-card-reservations.test.ts`. Fórmula, quincena, déficit y ahorro existen; compras pendientes excluidas tras TASK-003. TASK-004 corrigió F-02 y TASK-011 separó deuda/retiro sin duplicar fondos. |
| Proyecciones financieras | IMPLEMENTED | `cash-flow-projection.ts`, `CashFlowProjection.tsx`, `useIncomeData.ts`; pruebas de dominio/UI. Hasta el próximo cobro, saldo mínimo, pendientes y origen externo; estimación sin movimientos reales ni cargos futuros no registrados. |
| Metas de ahorro | IMPLEMENTED | `savings-goals.ts`, `useSavingsGoals.ts`, `SavingsGoals.tsx`, reglas `metasAhorro`; pruebas de dominio/hook/UI/reglas. Reservas sin dinero nuevo, liberar antes de archivar, archivadas inmutables y disponible oculto si falla carga. |
| Edición de movimientos | IMPLEMENTED | `useBudgetData.actualizarMovimiento`, edición de pago fijo, `useIncomeTransactions.ts`, `useExpenseAccount.ts`, formularios; pruebas de historial y formulario. Conserva ID y creación en flujos auditados. |
| Papelera y restauración | IMPLEMENTED | `src/lib/movement-trash/{server,client}.ts`, API `movements/trash`, `MovementTrash.tsx`; pruebas de cliente/UI/emulador. Copia y borrado atómicos, restauración exacta, bloqueo tras recalibraciones incompatibles; sin purga automática. |
| Exportación de movimientos | IMPLEMENTED | `src/lib/export/{repository,csv,client}.ts`, API `export/movements`, `ExportMovements.tsx`; pruebas unitarias/UI/emulador. CSV detalle/resumen, 366 días máximo, protección de fórmulas; no genera `.xlsx`. |
| Notificaciones push | PARTIALLY IMPLEMENTED | `usePushNotifications.ts`, `src/lib/push/`, API de push/cron, `public/firebase-messaging-sw.js`, `push-evaluation.test.ts`. Entrega, deduplicación y reintentos existen; TASK-005 corrigió selección de contabilizados y cargos fijos (F-03). Entrega real no probada. |
| Historial financiero atómico | IMPLEMENTED | `history/client-writes.ts`, `history/server.ts`, `history/read.ts`, `ChangeHistory.tsx`; `client-writes.test.ts`, `change-history.test.ts` y UI. TASK-007 añade fuente/evento/enlace verificables y categorías; no reconstruye pasado. Reglas definitivas lo exigen localmente; activación productiva pendiente en TASK-PUB-007 (F-06). |
| Registros de auditoría inmutables | IMPLEMENTED | `firestore.rules`, bloque `historialCambios`: `allow update, delete: if false`, UID/fecha/imágenes comprobados; `change-history.test.ts` rechaza falsificación, replay y modificación. Inmutabilidad frente al SDK cliente; Admin privilegiado puede modificarlos. No equivale a almacenamiento WORM ni a integridad criptográfica. |

## Hallazgos y trabajo priorizado

No se confirmó un P0 en el alcance revisado. Esto no sustituye una auditoría de seguridad exhaustiva ni certifica producción. TASK-001 no implementó correcciones; las resoluciones posteriores de TASK-002 y TASK-003 se identifican explícitamente abajo.

| ID | Prioridad | Hallazgo original, evidencia e impacto (resolución en hitos citados) | Tarea y regresión requerida |
| --- | --- | --- | --- |
| F-01 | P1 — RESUELTO en TASK-003 | La reserva sumaba compras pendientes a la deuda exigible. Ahora `credit-cards/summary.ts` usa `max(reservaContabilizada, pagosPendientes, 0)`. La clasificación y la línea oficial de compras usan `transaction-state.ts`, conservando históricos sin estado. El formulario ya no anuncia que las compras pendientes se reservan. | Regresiones de dominio y emulador, incluidos ejemplos A/B, detalladas abajo. F-02 (pagos externos pendientes) y F-03 (push) siguen abiertos; no se cambió el consumo variable ni se añadió UI nueva. |
| F-02 | P1 — RESUELTO en TASK-004 | La misma reserva usa todos los `pagosPendientes`, sin consultar `origenFondos`. Un pago pendiente externo puede inmovilizar efectivo operativo aunque `payment-origin.ts` lo excluya del ledger y la recalibración. `payment-origin.test.ts` no sustituye una prueba de reserva externa pendiente. | Separar origen en reserva; probar externo/propio, pendiente/contabilizado, legado y transición de estado sin duplicar salidas. |
| F-03 | P1 — RESUELTO técnicamente en TASK-005 | `push/repository.ts:cargarDatosTarjetas` consulta tarjetas, gastos y pagos, sin `pagosFijos`; `normalizarMovimientoTarjetaPush` ignora `estadoTarjeta`. `prepare-alerts.ts` pasa esos movimientos a un cálculo independiente. Puede avisar por compras pendientes, considerar pagos pendientes como cobertura y omitir deuda fija cargada a tarjeta. | Alinear los datos/cálculos push con el dominio oficial. Añadir casos de pendientes, contabilización, cargos fijos, principal/adicional y paridad con UI en `push-evaluation.test.ts`; no enviar notificaciones reales en tests. |
| F-04 | P1 — RESUELTO en TASK-002 | Se reprodujeron los 44 diagnósticos originales y se corrigió únicamente el tipado de cinco archivos de pruebas. `npm run typecheck` ejecuta `tsc --noEmit` con cero diagnósticos, sin exclusiones ni cambios a configuración estricta. | Resolución y validación detalladas en TASK-002, abajo. Mantener este comando en la validación habitual; automatizar CI sigue pendiente en F-09. |
| F-05 | P1 — RESUELTO en TASK-006; evidencia de publicación en TASKS | `firestore.rules`, `pagosFijos`: create llama `tarjetaIdUsuarioValido`, update solo llama `pagoFijoValido`. Este último comprueba texto/estado, no existencia de tarjeta del propietario. Una edición cliente puede introducir una referencia inexistente en su propio registro. No demuestra acceso a datos de otro UID. | Igualar validación de referencias de create/update; añadir pruebas adversariales de edición con tarjeta ajena/inexistente y propia válida. Revisar además existencia del compromiso referenciado. Requerirá reglas, emulador y aprobación Firebase por separado. |
| F-06 | P2 — contrato local implementado en TASK-007, activación pendiente | El historial es atómico en helpers, pero las reglas financieras no exigen un evento por cada mutación: permiten escrituras/borrados directos autorizados sin historial ni papelera. Además, tarjetas, compromisos, configuración e ingresos tienen create/update compartidos sin imponer conservación universal de `creadoEn`. Las entradas existentes sí son inmutables para el cliente. | Revisar el nivel de garantía deseado y la compatibilidad con clientes antiguos antes de endurecer reglas o centralizar escrituras. Probar intento de mutación sin evento y cambio de creación por colección. No afirmar auditoría completa ni WORM. |
| F-07 | P2 — presentación TASK-008 y confirmación TASK-010 implementadas; validación/publicación en TASKS | CreditCardsView muestra compras pendientes, pagos pendientes en tarjeta y deuda proyectada por tarjeta y agregado desde campos de dominio existentes. Los pagos pendientes se refieren al emisor, independientemente del retiro bancario. Crédito oficial separado; sin compensación entre tarjetas ni cambios de saldos/reservas. | Regresiones de agregado/UI, ceros, legacy, mixtos, crédito, independientes de banco, carga/error y ejemplos A/B. TASK-010 añade esa confirmación en su alcance separado; ver evidencia operativa en TASKS. |
| F-08 | P2 | Cálculos/normalización de tarjetas duplicados entre `budget/credit-cards` y `push`; comentarios antiguos de `timeline.ts` dicen que PagoFijo no conserva creación, y sobreviven identificadores históricos 2B. README apuntaba al hook como cálculo principal y AGENTS ordenaba reconstruir trabajo existente. | Mantener inventario/roadmap y, en tarea separada, revisar extracción compartida con pruebas de paridad. Este cambio documental solo corrige instrucciones y referencias; no refactoriza. |
| F-09 | P2 — infraestructura implementada en TASK-009; ejecución alojada pendiente | GitHub Actions valida fuentes, ambas fases de reglas, build/tipos y cuatro recorridos Chromium sobre app y emuladores reales. Login Google emulado, fuentes/eventos/enlaces y efectos financieros comprobados; no OAuth real/FCM/Safari/producción. | Resultados/estado Git en TASKS. Verificar Actions tras publicar; investigar por separado la observación multipestaña documentada abajo. |
| F-10 | P2 | No se verificó qué reglas están publicadas. README anterior anunciaba requisitos de publicación para origen externo, ahorro e historial; `firebase.json` no define destino y no hay `.firebaserc`. El service worker y rewrite contienen proyecto explícito. El build requiere acceso a Google Fonts. | Verificar despliegue/destino en una tarea autorizada, revisar recursos previos pendientes y documentar reproducibilidad del build. No desplegar desde la auditoría. |

Orden sugerido tras resolver F-04 y F-01: F-02 (TASK-004), F-03 (TASK-005) y F-05 (TASK-006) como correcciones independientes P1; continuar con garantías F-06 y presentación F-07. No se requiere una migración para interpretar movimientos antiguos sin estado (`contabilizada`) ni sin origen (`cuenta_gastos`). Ningún hallazgo autoriza alterar reglas de negocio, migrar datos o desplegar recursos.

## Validación de TASK-001

Entorno: Node 24.11.0, Java Temurin 21.0.12.1, dependencias y JAR del emulador disponibles. No se instalaron ni actualizaron paquetes.

| Comando | Resultado |
| --- | --- |
| `./node_modules/.bin/tsc --noEmit --incremental false` | FALLA preexistente: 44 diagnósticos en cinco archivos de pruebas. |
| `npm test` | PASA: 33 archivos, 397 pruebas. |
| `npm run lint` | PASA, sin diagnósticos. |
| `npm run test:rules` | PASA: 19 archivos, 433 pruebas, salida 0; Firestore emulado y mensajería simulada. Primer intento bloqueado por puertos del sandbox; repetición autorizada fuera del sandbox correcta. Avisos de búsqueda de metadatos no impidieron ejecución. |
| `npm run build` | PASA, salida 0, incluido el paso TypeScript de Next. Primer intento falló al descargar Geist/Geist Mono de Google Fonts por red; repetición autorizada con red correcta. No se modificó código para compilar. |
| `git diff --check` y revisión del diff | PASA: cuatro archivos documentales revisados; sin cambios de aplicación, reglas ni configuración. |

Fallos de TypeScript observados en TASK-001 (corregidos posteriormente en TASK-002):

- `src/hooks/__tests__/useBudgetSummary.test.tsx`: 40 diagnósticos TS2339 (propiedades sobre `never`) y TS7006 (parámetros `item`/`movimiento` implícitamente `any`), desde línea 234 hasta 966.
- `src/lib/export/csv.test.ts:19`: TS2345, unión de objetos con valores opcionales `undefined` no asignable a `URLSearchParams`/`Record<string, string>`.
- `src/lib/firestore/__tests__/change-history.test.ts:28`: TS2739, incompatibilidad de tipos `Firestore` (faltan `type`, `toJSON`).
- `src/lib/firestore/__tests__/export-movements.test.ts:110`: TS2345, parámetros con `undefined` no asignables a `Record<string, string>`.
- `src/lib/firestore/__tests__/firestore-main-income-config-rules.test.ts:1018`: TS2790, operando de `delete` no opcional.

El build Next no sustituye a la comprobación completa de tests con `tsc`. TASK-001 concluyó con estos fallos preexistentes explícitos, sin validación global verde; los resultados siguientes corresponden a su corrección autorizada en TASK-002.

## TASK-002 — estabilización TypeScript

Rama `fix/typescript-test-baseline`, creada desde `docs/project-baseline-audit` en `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. Los cuatro documentos de TASK-001 aún estaban sin commit y se conservaron; AGENTS permanece idéntico al inicio de TASK-002. No se hizo commit/push automáticamente.

Antes de editar se reprodujo el baseline: `npx tsc --noEmit` devolvió 44 diagnósticos; 397 pruebas unitarias y 433 de emulador pasaron, junto con ESLint y build. El emulador requirió puertos fuera del sandbox y el build acceso a Google Fonts; las repeticiones autorizadas confirmaron esos resultados.

| Archivo de pruebas | Diagnósticos iniciales y causa raíz | Corrección |
| --- | --- | --- |
| `src/hooks/__tests__/useBudgetSummary.test.tsx` | 40 TS2339/TS7006. TypeScript no sigue la asignación a una variable local realizada dentro de `Probe` al renderizar React; el retorno se estrechaba a `never`, perdiendo también el contexto de tipos de callbacks. | Captura en un objeto con propiedad opcional `ReturnType<typeof useBudgetSummary>`, siguiendo el patrón existente de `calendar-budget.test.tsx`; comprobación de presencia antes de devolver. |
| `src/lib/export/csv.test.ts` | Un TS2345. La tabla heterogénea infería propiedades ausentes como opcionales `undefined`, incompatibles con `URLSearchParams`. | Tipo contextual `Record<string, string>` en `it.each`, conservando exactamente los cinco casos y aserciones. |
| `src/lib/firestore/__tests__/change-history.test.ts` | Un TS2739. El entorno de reglas devuelve Firestore compatible, mientras el estado estaba declarado como Firestore modular. | Obtener la instancia modular desde una referencia de colección creada con el mismo cliente autenticado; sin conversiones inseguras ni cambios al historial o permisos. |
| `src/lib/firestore/__tests__/export-movements.test.ts` | Un TS2345. Unión de parámetros heterogéneos con propiedades opcionales `undefined` frente a `Record<string, string>`. | Tipar explícitamente la tabla de tres casos antes del bucle; mismos valores y aserciones. |
| `src/lib/firestore/__tests__/firestore-main-income-config-rules.test.ts` | Un TS2790. El caso negativo eliminaba `intervaloDias` de un fixture inferido como completo y obligatorio. | Declarar esa copia como `Partial<ReturnType<typeof ingresoPrincipalBase>>` antes de quitar el campo; mantiene la prueba de rechazo del documento incompleto. |

Se añadió únicamente el script `"typecheck": "tsc --noEmit"` a `package.json`. No se modificaron interfaces de producción, dependencias, `tsconfig.json`, reglas Firestore, cálculos, autenticación ni comportamiento del historial. No se quitaron pruebas, no se debilitaron aserciones y no se añadieron `any`, supresiones, exclusiones o cambios al modo estricto. No se identificó un nuevo defecto de producción al corregir estos errores de tipado; los demás hallazgos siguen abiertos.

Validación final ejecutada en TASK-002:

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | PASA, cero diagnósticos. |
| `npm test` | PASA, 33 archivos y 397 pruebas; misma cantidad inicial. |
| `npm run test:rules` | PASA, 19 archivos y 433 pruebas, salida 0; misma cantidad inicial. Solo emulador local y mensajería simulada. |
| `npm run lint` | PASA, sin diagnósticos. |
| `npm run build` | PASA, incluido el paso TypeScript de Next y generación de rutas de producción. |
| `git diff --check` y revisión de alcance/aserciones | PASA; cambios TASK-002 limitados a cinco pruebas, `package.json`, README, ROADMAP y CHANGELOG; documentación previa de TASK-001 preservada. |

Los avisos de búsqueda de metadatos del SDK Admin durante el emulador no causaron fallos. La publicación remota, la entrega push real y los hallazgos financieros restantes siguen fuera de esta tarea.

## TASK-003 — compras pendientes sin reserva bancaria

Rama `fix/pending-card-reservations`, iniciada con árbol limpio desde `9bce734565dc659fd1b7367ef87b9bb35e0a85b9`. Se verificaron los commits de TASK-001 (`ef14d11`) y TASK-002 (`9bce734`). No se hicieron migraciones ni escrituras a datos de producción.

### Causa y recorrido comprobado

1. `useBudgetData.ts` persiste el estado mediante helpers auditados. `budget-data-normalizers.ts` interpreta estado ausente como contabilizado en tarjeta y usa null fuera de tarjeta. El listener conserva pendientes; el historial de movimientos los identifica y la edición actualiza el mismo documento.
2. `credit-cards/summary.ts` ya separaba contabilizadas/pendientes antes de sumar saldos oficiales, evaluar cobertura principal y actividad adicional. Sin embargo, al construir `montoReservarCuenta` sumaba `totalCargosPendientes` a la deuda exigible; ese era el origen de F-01. La línea cronológica interna tampoco excluía compras pendientes por sí misma si se la invocaba sin clasificar previamente.
3. `useCreditCardSummaries`/`aggregate.ts` producen resúmenes oficiales. `BudgetDashboard.tsx` pasa su reserva a `ExpenseAccountCard.tsx`, que llama `expense-account/summary.ts` y `fixed-reserves.ts`. Por esa entrada, la compra pendiente aumentaba `totalDeudaTarjetas` (la reserva de tarjetas), `totalComprometido` y reducía `disponibleReal`. No provocaba un egreso bancario real.
4. `cash-flow-projection.ts` usa expresamente `saldoProyectado`; `CashFlowProjection.tsx` lo presenta como estimación, no disponible. Esto es intencional y permanece igual. Comida/gas y carry-over siguen consumiendo gastos según sus reglas existentes, sin rediseño en esta tarea.
5. Push tiene su carga/cálculo separado con la discrepancia F-03, reservada para TASK-005. No se modificó. Los pagos externos pendientes siguen el cálculo existente de F-02, reservado para TASK-004.

### Implementación y regresiones

`transaction-state.ts` centraliza la definición de transacción contabilizada (`estadoTarjeta !== "pendiente"`), preservando documentos históricos. Se usa en la clasificación del resumen y como protección de compras de la línea cronológica oficial. Las funciones de suma por fecha siguen sumando el subconjunto que reciben: el resumen les entrega por separado compras contabilizadas y pendientes, sin perder la proyección.

La reserva pasa a `max(reservaContabilizada, pagosPendientes, 0)`. La deuda contabilizada sigue calculándose con las ventanas, cobertura y adicional existentes. No se reserva toda la deuda fuera de ventana. El formulario solo corrige su explicación del cargo pendiente; no hay métricas nuevas ni confirmación en un clic.

Se añadieron **20 casos unitarios** en `pending-card-reservations.test.ts`: solo pendientes/solo contabilizadas dentro y fuera de ventana, mezcla A/B, históricos sin estado, línea cronológica y corte, compras tras cobertura, edición, eliminación, varias tarjetas, cargos fijos parciales/completos, solapamiento por tarjeta, crédito a favor, límites de recalibración y débito, quincena fija, ahorro, déficit y proyección explícita. Un caso adicional dentro de esos 20 conserva la reserva externa pendiente existente para evitar resolver F-02 accidentalmente.

Se añadieron **dos casos de emulador**: persistencia/edición/contabilización sobre el mismo ID con historial atómico y creación original conservada (`change-history.test.ts`), y eliminación/restauración de compra pendiente con efectivo, reserva y disponible invariantes (`movement-trash.test.ts`). Las pruebas anteriores de reglas, recalibración y ahorro también se ejecutan completas.

Se corrigieron seis expectativas en cinco tests existentes, sin eliminar pruebas ni aserciones:

| Test | Reserva anterior → correcta | Motivo |
| --- | --- | --- |
| Separa contabilizadas/pendientes | 25 → 20 | Fuera de ventana, compra pendiente 25 excluida; pago pendiente 20 sigue reservado. |
| Compra pasa a contabilizada | 50 → 0 mientras está pendiente | No hay reserva por compra pendiente; al contabilizar fuera de ventana se conserva la regla temporal existente. |
| Edición de compra pendiente | 50 → 0 y 75 → 0 | Cambiar el importe pendiente solo modifica el importe pendiente/proyectado. |
| Compras y pagos pendientes en Comprometido | 100 → 60 | Compra pendiente 100 excluida; pago pendiente 60 se conserva. Se corrigió también el nombre del test. |
| Múltiples cargos/pagos pendientes | 60 → 40 | Compras pendientes 60 excluidas; pagos pendientes acumulados 40 se conservan. |

Las nuevas pruebas fallaron antes de corregir el dominio y pasaron después. En el ejemplo A, la reserva incorrecta de 175/comprometido 525/disponible 1475 pasa a 100/450/1550. Al contabilizar en ventana (B), la reserva vuelve a 175 por deuda real, no por proyección:

| Resultado | A: compra 75 pendiente | B: misma compra contabilizada |
| --- | --- | --- |
| Saldo oficial tarjeta | 100 | 175 |
| Compras pendientes | 75 | 0 |
| Saldo proyectado tarjeta | 175 | 175 |
| Reserva tarjeta | 100 | 175 |
| Reservas fijas / solapamiento / ahorro | 150 / 0 / 200 | 150 / 0 / 200 |
| Comprometido | 450 | 525 |
| Disponible real | 1550 | 1475 |
| Saldo bancario | 2000 | 2000 |

Validación final: `npm run typecheck` sin diagnósticos; `npm test` **417 pruebas / 34 archivos** (antes 397/33); `npm run test:rules` **435 pruebas / 19 archivos** (antes 433/19); ESLint, build de producción y `git diff --check` correctos. Emulador local y mensajería simulada; el build usa red para Google Fonts. No se modificaron reglas, dependencias, interfaces/persistencia ni helpers de historial.

Una comprobación final sin caché detectó copias locales duplicadas `cache-life.d 2.ts`, `routes.d 2.ts` y `validator 2.ts` en `.next/types` (TS6200/TS2300). Se verificó que sus bytes eran idénticos a los archivos generados normales y se trasladaron a un respaldo temporal fuera del repositorio. La comprobación completa sin caché volvió a pasar; no se excluyeron archivos en TypeScript ni se modificaron fuentes para ocultar errores. La causa de aparición de esas copias locales no se determinó.

**Incidencia pendiente de investigación:** determinar el origen y la recurrencia de los duplicados generados en `.next/types`. La corrección de F-01 no resuelve esa causa; no se cambió `tsconfig.json`, el modo estricto ni las exclusiones para ocultarla. Cualquier investigación posterior requiere su propio alcance autorizado y debe conservar evidencia antes de limpiar artefactos.

La fórmula de cuenta operativa permanece `reservasFijas + tarjetasReservadas - solapamiento + ahorroApartado`, con disponible igual a saldo menos comprometido. Se preservan quincena, reserva fija completa durante parciales, solapamiento por tarjeta, recalibración, ahorro, ventanas, déficits y cargos fijos con tarjeta. No requiere publicación Firebase ni migración. TASK-004 no se inició.

## Límites y publicación

No se inspeccionaron secretos ni datos financieros de producción; tampoco reglas desplegadas, configuración remota, estado real de Vercel/cron, permisos de cuentas de servicio o entrega push real. La inspección estática identifica riesgos, no mide incidentes ni prueba explotación en producción.

TASK-001, exclusivamente documental, no requiere publicación Firebase, índices ni migraciones. No es posible confirmar o descartar publicaciones pendientes de tareas anteriores sin revisar el entorno remoto con autorización. Cualquier cambio futuro a reglas seguirá la aprobación de AGENTS §22 y `npm run deploy:rules -- --project <proyecto-verificado>`.

TASK-002 tampoco requiere publicación Firebase: solo cambia pruebas, un comando de validación y documentación. No modifica reglas, índices o configuración Firebase.

La prioridad histórica tras TASK-003 fue F-02, seguida de F-03 y F-05, ya corregidos por TASK-004/005/006. La secuencia recuperada es TASK-008 → TASK-009 → TASK-010 → TASK-012; consultar [TASKS.md](TASKS.md) para dependencias y decisiones de publicación. Commit y push requieren aprobación explícita.

## Resolución técnica F-02 — TASK-004

El resumen filtra pagos pendientes con `pagoTarjetaSaleDeCuenta` únicamente al calcular `montoReservarCuenta`. Los importes pendientes totales/proyectados siguen incluyendo externos y la deuda exigible no se libera anticipadamente. Sin cambios de esquema, reglas, historial ni push. Regresiones de origen legacy, ventana, mezclas, transición y varias tarjetas; validación final en TASKS.

## TASK-005 — datos oficiales para alertas de tarjetas

Se filtran compras/pagos pendientes con la misma normalización y definición contabilizada del dominio. La carga push añade pagos fijos de método tarjeta, prefija IDs y conserva orden de inicio de día de la línea oficial. Sin cambios al calendario, entrega, deduplicación, consumo variable o saldos bancarios. Nueve casos nuevos de emulador comparan dominio/push y comportamiento de alertas: posted/pending/legacy, cargos fijos, saldo solo pendiente y adicional tras cobertura. No se enviaron notificaciones reales. F-08 (implementaciones separadas) permanece abierto; no se requiere Firebase ni migración.

TASK-005 validada: 423 unitarias, 444 emulador, TypeScript 0, lint/build/diff correctos. Pendiente de aprobación Git; resolución técnica no implica despliegue de aplicación.

## TASK-006 — validación de referencias en edición

Se añade `tarjetaIdUsuarioValido` a update de pagosFijos igual que create. Sin cambios de esquema ni cálculos; campos legacy bancarios opcionales conservados y compromiso no se exige para evitar incompatibilidad histórica. Ocho casos adversariales/de éxito de emulador. El cambio requiere publicar el archivo completo de reglas en `control-gastos-f89e4`; no se desplegó ni se asume protección activa en producción.

Validación TASK-006: 423 unitarias, 452 Firestore (+8), typecheck sin caché 0 tras build, ESLint/build/diff correctos. Primer typecheck tuvo TS6053 sobre duplicados `.next` ausentes; repetición secuencial correcta sin cambios de configuración. Se mantiene investigación local pendiente. Solo publicar `firestore:rules` tras autorización separada; tareas anteriores no introdujeron recursos Firebase nuevos, pero el estado remoto del baseline legacy no fue comprobado.

## Nueva prioridad P1 — TASK-011: estados independientes de pago y liquidación bancaria

Requisito explícito del usuario, sin asignar un identificador F inexistente. Registro operativo y criterios completos en [TASKS.md](TASKS.md#task-011); estado inicial PLANNED. Orden estratégico: corrección de seguridad TASK-006 → TASK-011 → mejoras P2 TASK-007/TASK-008/TASK-009 → mejora P3 TASK-010. TASK-007 pasa a depender de TASK-011; el resto mantiene su cadena y la incluye transitivamente.

Separar pago pendiente/contabilizado por el emisor de retiro bancario pendiente/completado. La deuda oficial cambia solo con contabilización y el efectivo real solo con retiro completado. Reservar fondos operativos mientras corresponda al retiro pendiente sin duplicarlos ni volver a exigir fondos debitados; externos nunca reservan ni retiran efectivo operativo. Ambos estados deben editarse independientemente sobre el mismo documento y mostrarse en formulario/historial. Inspeccionar el modelo existente antes de elegir campos; preservar históricos, recalibración, proyecciones e historial atómico/inmutable y revisar reglas, normalización, push y resúmenes.

Regresión requerida: las cuatro combinaciones, pagos parciales/múltiples, transiciones, edición de importes, externos, históricos, eliminación/restauración, recalibración, proyecciones y disponible sin doble deducción/reserva. La definición técnica depende de inspección futura; no se implementa ahora ni se inventan reglas adicionales. TASK-007 debe preservar estos flujos al fortalecer auditoría; TASK-008 debe distinguir los estados al definir métricas; TASK-009 cubrirlos al seleccionar flujos integrales; TASK-010 mantener la actualización independiente sobre el mismo ID.

## Comparación remota autorizada de reglas — 2026-12-08

Firebase Rules API, proyecto `control-gastos-f89e4`, release `cloud.firestore`, ruleset `4a92f261-d77e-4773-9952-6d82b793e7ff` (actualizado `2026-11-03T14:16:12.069049Z`). Única diferencia frente a `firestore.rules`: TASK-006 añade validación de pertenencia/existencia de tarjeta al editar pagos fijos. No existen otras diferencias pendientes en el archivo, incluidas las reglas previas de ahorro e historial. Esta consulta resuelve la incertidumbre anterior sobre este archivo, no acredita otros recursos o despliegue de aplicación.

La publicación rechazaría referencias de tarjeta ajena/inexistente en ediciones cliente; referencias huérfanas deberán corregirse antes de guardar. No migra datos, no cambia cálculos ni controla SDK Admin. No se desplegó Firebase; se requiere aprobación independiente para publicar únicamente `firestore:rules`. Evidencia operativa y hashes Git en TASKS.

## Implementación técnica TASK-011

Pago de tarjeta y retiro bancario ahora tienen estados independientes: `estadoTarjeta` conserva la contabilidad oficial y push; `estadoBanco` y `fechaLiquidacionBanco` gobiernan efectivo y fotografía bancaria. No existían campos equivalentes. Legacy infiere banco desde estado de tarjeta/fecha original, sin migración. El formulario/historial permiten y muestran ambas dimensiones sobre el mismo ID, preservando escrituras auditadas.

La reserva suma retiros operativos pendientes y la parte de obligación exigible que no cubren pagos operativos enviados aún no contabilizados. Así un pago contabilizado con retiro pendiente sigue reservado y uno debitado sin contabilizar no exige los fondos de nuevo. Se mantienen ventanas, deuda oficial, ahorro, fijos y solapamiento. Proyección contabiliza cada salida bancaria una vez; externos quedan excluidos del efectivo. Recalibración incluye completados por fecha bancaria y conserva IDs anteriores. Se revisó push: sigue exclusivamente estado del emisor, con regresiones para las cuatro combinaciones.

Requiere nueva publicación de `firestore:rules` para los dos campos validados conjuntamente; la autorización/despliegue de TASK-006 no cubre este cambio. Recalibración consulta los pagos del usuario completos porque fecha de tarjeta no limita fecha de liquidación; coste de lectura proporcional al historial, pendiente de valorar optimización si crece. Clientes antiguos no conocen estados independientes: deben usar la versión actual para editarlos de forma consciente. No se modifica producción ni se migra la fotografía histórica. Evidencia de validación y publicación en TASKS.

## TASK-007 / F-06 — investigación de garantías y compatibilidad

Revisión desde TASK-011 publicada, sin cambios de aplicación o reglas. El límite comprobado es asimétrico: un evento cliente debe describir una mutación válida y atómica, pero una mutación autorizada puede omitir el evento. `history/client-writes.ts` usa IDs aleatorios sin referencia verificable en el documento financiero. El endurecimiento requiere definir un contrato de enlace o mover/controlar las escrituras; no basta con añadir una comprobación al esquema del evento.

| Superficie | Garantía actual comprobada | Brecha a especificar |
| --- | --- | --- |
| Historial cliente | UID propio, antes/después exactos con get/getAfter, append-only | Mutaciones financieras no obligadas a generar evento; no existe enlace desde mutación a ID de evento |
| Gastos, pagos de tarjeta, pagos fijos, movimientos de cuenta | Helper transaccional; creación protegida en update | Reglas permiten escrituras/borrados directos sin historial ni papelera |
| Tarjetas, compromisos, configuraciones, ingresos | Helpers auditados en aplicación | Create/update compartidos, sin conservación universal de creación; variantes legacy deben revisarse por colección |
| Ahorro | Helper/transacción auditados; creación conservada y archivadas protegidas | Reglas no exigen evento en cada mutación |
| Papelera, restauración y recalibración | Transacción Admin auditada y comprobación de UID/permisos | Admin no está sujeto a reglas; no equivale a inmutabilidad frente a operadores privilegiados |

Decisión necesaria antes de READY: auditoría obligatoria con actualización coordinada (clientes actuales sin nuevo contrato dejarían de escribir) o compatibilidad gradual con bypass de auditoría declarado temporalmente. No se elige unilateralmente una política de retiro de clientes. La compatibilidad de los campos bancarios publicada en TASK-011 no resuelve este nuevo contrato de seguridad. El estado y pregunta pendientes se mantienen en TASKS; F-06 permanece abierto.

Matriz de regresión a concretar tras respuesta: cada colección/create/update/delete; operación sin evento, imágenes falsas, UID/ruta ajenos, evento reutilizado/duplicado, timestamps originales, mutación/evento fallan juntos, concurrencia y reintentos, legacy, eliminación/recuperación/recalibración y estados de TASK-011. Mantener aislación, datos y eventos históricos sin migración fabricada ni garantía WORM. No hay implementación validada de TASK-007 todavía.

## Decisión e implementación TASK-007 — auditoría obligatoria coordinada

El usuario resolvió la decisión anterior: objetivo final obligatorio, actualización coordinada/gradual de aplicación y reglas. Contrato v1 sin campos nuevos en documentos financieros: enlace estable por documento en `auditoriaFinanciera/{coleccion}/documentos/{id}` → evento nuevo, con coincidencia bidireccional e imágenes exactas, en la misma operación atómica. Reglas definitivas rechazan mutaciones sin contrato y borrado cliente; historial sigue append-only. Legacy adopta el contrato al editarse sin inventar pasado, conserva lectura/creación original y estados independientes de TASK-011. Categorías configurables ahora auditadas. Reparación de listas legacy, recalibración y papelera/restauración usan un único helper Admin que escribe mutación/evento/enlace conjuntamente. No se afirma protección frente a consola/scripts con credenciales Admin ni WORM.

Se incluyen reglas transitorias idénticas salvo puerta de activación, verificador de sincronización, marcador de versión sin caché y aviso de recarga voluntaria ante rechazo. El helper no recarga formularios ni degrada seguridad; reintenta solo cambios leídos obsoletos comprobados, también en grupos. Límites probados: tres categorías o dos registros con distintas referencias externas por transacción. Reordenar empates legacy que requiera más de tres cambios se rechaza antes de escribir; no se fragmenta en mutaciones parcialmente aplicadas.

La publicación se separa en **TASK-PUB-007**: integración a main y Vercel autorizados/verificados, fase transitoria con responsable/plazo de cierre explícitos, actualización de clientes y posterior aprobación/activación final verificada. Esto no bloquea TASK-008 una vez completada la implementación TASK-007 en Git. No se publica una regla restrictiva antes de comprobar producción compatible. Rollback conserva contrato v1 o pausa escrituras; volver a una excepción requiere aprobación y ventana explícitas, nunca indefinida. Procedimiento e inventario en [docs/AUDIT-ROLLOUT.md](docs/AUDIT-ROLLOUT.md); estados, resultados y evidencia en TASKS.

Las pruebas anteriores de esquemas y legacy conservan sus aserciones bajo la fase transitoria; una suite definitiva nueva cubre cada colección y ataques. Ambas forman parte de la suite completa. Ninguna se elimina/omite. La activación efectiva de F-06 en producción permanece pendiente y no se deduce de validación local, Git o un marcador de versión.

## TASK-008 — presentación de pendientes y deuda proyectada

El agregador suma los campos `comprasPendientes`, `pagosPendientes` y `saldoProyectado` de cada tarjeta con redondeo a centavos; conserva la misma lista de tarjetas, incluidas inactivas, y el suelo0 de deuda proyectada existente por tarjeta. No compensa crédito de una tarjeta contra deuda de otra. CreditCardsView presenta las tres métricas por tarjeta sin abrir detalles y como agregado, con saldo oficial/pagos/compras contabilizadas etiquetados explícitamente. “Pagos pendientes en tarjeta” describe reconocimiento del emisor, nunca un retiro bancario pendiente. Crédito a favor oficial sigue separado; no se inventa crédito proyectado. Carga o error oculta importes parciales.

No modifica `summary.ts`, cálculos bancarios, ventanas, categorías, consumo variable, persistencia ni reglas. Es presentación y sumas derivadas; no hay writes que puedan omitir el contrato v1. AUDIT-ROLLOUT.md y TASK-PUB-007 siguen rigiendo la publicación futura; subir TASK-008 a Git no publica reglas ni acredita activación en producción. La confirmación en un clic permanece en TASK-010.

Regresiones nuevas: 6 de agregado y 8 de UI. Fixture A/B: oficial100, compra pendiente75 y deuda proyectada175; al contabilizar, oficial175/pendiente0/proyectada175. Pago de emisor pendiente40 mantiene oficial100 y proyección135 con compra pendiente75, sea el banco pendiente o completado. Se conservan todos los tests previos; solo se amplía la expectativa de agregado vacío con los tres campos nuevos en0.

Incidencia local reiterada durante TASK-008: TS6200/TS2300/TS2428 por tres copias `cache-life.d 2.ts`, `routes.d 2.ts`, `validator 2.ts` en `.next/types`. Se compararon bytes con originales (idénticos), preservaron copias/mtime/ctime/SHA en `/private/tmp/task008-next-duplicates-emhqzxtk/manifest.json` y se movieron a ese respaldo antes del build. Sin cambios de tsconfig, exclusiones o configuración para ocultarlas; causa/recurrencia sigue pendiente de investigación. No se considera resuelta por esta tarea.

Validación TASK-008: 473 unitarias, 513 Firestore, TypeScript0 sin caché tras build, ESLint/build/artefactos/diff correctos. Sin writes ni recursos Firebase nuevos. Publicación Git/estado operativo en TASKS.

## TASK-012 — Credit Card Installment Plans (P1)

Nueva solicitud registrada el 2026-12-09 con estado inicial **PLANNED**. El registro completo, dependencias y criterios están en [TASKS.md](TASKS.md#task-012). No se implementa mientras se cierra TASK-008 ni se reconstruyen compras/pagos existentes. Primero se completa el trabajo pendiente y la estabilización: TASK-008 → TASK-009 → TASK-010 → TASK-012. TASK-010 es precedencia operativa propuesta, no dependencia financiera estricta; la prioridad P1 de planes no elimina las dependencias de seguridad y validación.

Se contemplan múltiples planes por tarjeta, conversión de compras o saldo elegible ya incluido en deuda, principal original/restante, descripción, inicio, frecuencia/vencimientos, número de cuotas, progreso/restantes y finalización estimada. Modelos a soportar/evaluar: sin intereses, amortización con tasa anual, cargos periódicos fijos y calendario personalizado del emisor. Importes/calendarios del emisor prevalecen cuando corresponda; costes estimados y cargos reales se presentan separados. Incluir corrección/cancelación y liquidación anticipada. No se eligen aún tipos, nombres de campos o colecciones.

La conversión no añade principal existente otra vez; intereses/cargos futuros no son deuda oficial y los reales se contabilizan exactamente una vez. Las cuotas futuras alimentan proyecciones sin duplicar el saldo previsto actual, sin retiros inmediatos ni reservar todo el financiamiento. La obligación actual conserva la lógica de ventanas. Registrar una cuota no equivale a un pago. No inventar asignación de pagos entre planes y deuda ordinaria. Preservar pendientes, estados independientes/origen externo de TASK-011, ahorro, fijos/solapamiento, ciclos y recalibración. Evaluar sección en CreditCardsView con calendario, principal, costes, progreso, próxima cuota y acciones; distinguir saldo oficial, principal financiado, obligación actual, futuro y estimaciones.

Impacto: TASK-008 proporciona la presentación separada sin ampliar su implementación; TASK-009 debe entregar CI/E2E reproducible y cobertura existente de auditoría/estados antes de este cambio significativo; TASK-010 conserva su alcance opcional y actualización auditada del mismo movimiento. TASK-007 y TASK-011 son dependencias completadas; TASK-008 y TASK-009 pendientes impiden iniciar planes. TASK-PUB-007 mantiene su activación productiva separada: no bloquea especificación/pruebas locales, pero todo cambio futuro de reglas debe revisar [AUDIT-ROLLOUT.md](docs/AUDIT-ROLLOUT.md), ambos artefactos, producción compatible y aprobaciones; nunca activar exigencia antes de tiempo.

Antes de implementar se deben resolver con evidencia o decisión explícita las reglas de elegibilidad/financiación parcial y compras pendientes, cálculo particular del emisor, asignación de pagos parciales y cargos reales, interacción cuota/mínimo/objetivo, liquidación anticipada y correcciones con movimientos contabilizados. No resolverlas unilateralmente ni interrumpir las tareas actuales para preguntar sobre ellas. Revisar de nuevo la ruta Firestore → normalización → dominio → hooks → UI: hoy cash-flow-projection prevé saldo por tarjeta y no cuotas, por lo que integrar un calendario nuevo exige prevenir doble proyección.

Regresiones futuras obligatorias: los cuatro modelos, centavos/ajuste final, múltiples planes, conversión sin deuda duplicada, cargos reales/estimados, pagos parciales/anticipados y cambios de estado, externos/banco independiente, ventanas/reservas/disponible, proyecciones/recalibración, legacy/pendientes, historial atómico con creación preservada y aislamiento entre usuarios. Todas las escrituras deben usar contrato v1, validación explícita y autorización servidor existente. El registro documental no crea recursos Firebase ni funcionalidad financiera.

### Observación de sesión en varias pestañas — entorno E2E TASK-009

Durante la ampliación exploratoria del escenario de compras (fuera de la aceptación inicial de cuatro recorridos) se abrió una segunda Page del mismo BrowserContext después del login Google emulado; la segunda llegó al dashboard, pero la primera regresó al login y perdió el formulario abierto. Reproducción: `login(page)` → `page.context().newPage()` → `mirror.goto("/")` → comprobar Comprometido100 en mirror → abrir Registrar gasto en page; su input acaba desconectado y el snapshot muestra LoginScreen. Traza del intento fallido preservada temporalmente en `/private/tmp/task009-multitab-investigation/`.

Investigación registrada separadamente como [INV-001](TASKS.md#inv-001), PLANNED, con priorización al reanudar; la evidencia siguiente es local emulada.

Hipótesis por verificar: getAuth usa persistencia predeterminada mientras signInWithGoogle selecciona explícitamente browserLocalPersistence; el segundo inicio podría migrar almacenamiento y propagar salida a la primera pestaña. El reloj fijo/emulador también debe descartarse. No se ha probado en Google/producción y no se cambia autenticación para resolver una hipótesis. Este experimento no forma parte de las cuatro pruebas finales ni se presenta como garantía multipestaña; no existía una prueba anterior eliminada u omitida. Requiere investigación/corrección con alcance propio y prueba de regresión antes de afirmar soporte validado. Los casos de sesión por recarga y aislamiento en contextos diferentes siguen siendo obligatorios de TASK-009.

## TASK-009 — CI y recorridos integrales de navegador

Tras verificar TASK-008 y registro TASK-012 con sus cierres remotos y árbol limpio, se creó `test/ci-and-financial-e2e` desde `2881294`. Se evaluó Vitest/Firebase existentes: no había runner de navegador ni workflow. Se añadió únicamente Playwright dev1.65.2 con sus dos paquetes, sin actualizar versiones previas; Chromium ejecuta la aplicación Next y el popup local Google de Auth Emulator, con autorización habitual y API servidor reales. No hay modo de omitir AuthGate, endpoint de login de pruebas ni respuestas financieras simuladas.

El runner fija demo-presupuesto-e2e y puertos loopback, sustituye configuración/credenciales y rechaza destinos incompatibles. SDK cliente conecta explícitamente a Auth/Firestore locales; Admin admite la misma configuración solo fuera de producción, con guardas de proyecto/endpoints. Firebase estándar/producción conserva su inicialización con credenciales. No se cambia ningún esquema, regla definitiva/transitoria, fórmula ni dato productivo. La configuración firebase.e2e.json solo organiza emuladores; no requiere publicación Firebase ni inicia TASK-PUB-007.

Workflow con permisos contents:read en PR/push, Node22/Java21, npm ci, Chromium, lint, unitarias, ambas suites de reglas, build seguido de typecheck completo y navegador; sin pasos de deploy/merge ni secretos reales. Fallos conservan trazas/capturas siete días; artefactos fuera de Git/ESLint, sin excluir fuentes o tests. YAML y secuencia revisados localmente. No se acredita ejecución alojada antes de publicar el workflow.

Cuatro recorridos ejecutados: (1) solicitud de acceso, aprobación de fixture, sesión por recarga, segundo usuario limpio y lectura ajena403; (2) cuatro combinaciones tarjeta/banco con edición del mismo ID y creación preservada, pagos externos, reservas/efectivo/disponible; (3) ahorro no crea movimientos, recalibración conserva apartado y fotografía de débito legacy sin volver a restarlo tras recarga; (4) compra pendiente/posted con cifras100/175, mismo ID/creación, fuente/evento/enlace, mutación sin auditoría e intento de editar historial rechazados, papelera/restauración exacta tras recarga. Nueve pruebas unitarias nuevas de aislamiento rechazan producción, proyecto real, endpoints remotos e incompletos. Todos los casos financieros usan importes sintéticos.

Límites: Google está emulado; no FCM/Safari/producción ni garantía multipestaña. El experimento adicional de pestañas descrito arriba permanece pendiente de investigación independiente. El primer popup requirió esperar carga y bloquear sus CDN opcionales; aserciones ajustadas al DOM real y a la imagen posterior a edición. Los tests esperan cierre de formulario confirmado antes de la siguiente operación, sin sleeps ni force clicks. Estado, validación local, publicación Git y consulta CI alojada en TASKS; estas evidencias se mantienen separadas.

## TASK-013 — Modern Shared Date Picker (P2)

Registrada como **PLANNED**, después de TASK-012, sin implementación. [Requisitos y aceptación completos](TASKS.md#task-013): calendario compartido morado, cómodo en desktop/móvil, navegación y selección de mes/año, Hoy, accesibilidad y entrada manual práctica; evaluar su uso en fechas financieras existentes y cuotas futuras, preservando selectores especializados.

No cambia formatos, fechas locales, quincenas/ventanas/cortes, liquidación, fronteras bancarias ni auditoría. Preferir dependencias existentes/gratuitas; pruebas unitarias/E2E de fechas, interacción y navegadores más validación requerida antes de implementar/completar. Secuencia pendiente: TASK-010 → TASK-012 (decisiones materiales previas) → TASK-013 → TASK-014. INV-001 permanece como investigación independiente, sin impacto productivo demostrado. Desarrollo pausado por el usuario; estado y punto de reanudación en TASKS.

## TASK-014 — Historical Biweekly Carry-Over Report (P2)

Registrada **PLANNED**, después de TASK-013, sin implementación ni reanudación del desarrollo. [Especificación y aceptación](TASKS.md#task-014): informe **Historial de arrastres** con detalle por período/categoría, entrada, generación y salida separados; filtros, resumen, barras con signos/etiquetas, detalles desplegables, móvil y evaluación de CSV existente. Métricas históricas deben medir generación independiente, no sumar saldos de arrastre sucesivos.

Investigar períodos/ciclos, gasto elegible y configuración histórica antes de implementar. El dominio vigente transfiere excesos de gasto y no acumula sobrantes positivos como crédito; comida/gas usan quincenas calendario mientras los cobros tienen ciclos propios. Aclarar presentación de sobrante frente a transferencia efectiva sin cambiar reglas ni asumir que ambos calendarios son equivalentes. No aplicar límites actuales a historia modificada: distinguir datos fiables, estimaciones/no disponibles y período abierto; no fabricar importes ni movimientos. Reutilizar cálculo/CI/E2E autoritativos, preservar saldos/reservas/ahorro/aislamiento/auditoría y probar ausencia de doble conteo. TASK-PUB-007 e investigaciones conservan su estado independiente; pausa posterior a TASK-009 vigente.

## TASK-010 — contabilización directa de pendientes

Acción **Contabilizar** en el historial para compras y pagos de tarjeta explícitamente pendientes, con progreso, bloqueo de acciones y errores/reintento. La operación reutiliza helpers de auditoría v1, lee la versión vigente y cambia solo estado/timestamp (materializando los campos bancarios existentes cuando el pago legacy los omite para conservar su inferencia). Mantiene ID, creación, datos concurrentes, origen externo y retiro independiente. Repetición/concurrencia no crea eventos adicionales; no hay escrituras optimistas ni borrado/recreación.

No cambia fórmulas, tipos persistidos, dependencias, reglas ni recursos Firebase; TASK-PUB-007 e INV-001 conservan su alcance. Criterios/regresiones/resultados en [TASKS](TASKS.md#task-010); el flujo de aplicación se describe en README sin duplicar la implementación. La siguiente tarea es TASK-012 tras publicar y cerrar TASK-010, con decisiones financieras previas a implementar.
