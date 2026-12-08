# Presupuesto Felo — baseline y roadmap

Auditoría TASK-001 realizada el 2026-12-08 sobre `6dab6c7618cd1f7013985e8aafddc2cce11608bc` (`feat: add atomic financial change history with immutable records`). Fecha de auditoría tomada del entorno; las fechas de hitos se toman de Git.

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

Las rutas son evidencia del árbol auditado; las pruebas citadas se ejecutaron en esta auditoría.

| Funcionalidad | Estado | Evidencia y límites |
| --- | --- | --- |
| Autenticación y autorización | IMPLEMENTED | `src/contexts/AuthContext.tsx`, `src/components/auth/AuthGate.tsx`, `src/lib/auth/admin-server.ts`, API `admin/users` y `admin/access-requests`; `AuthGate.test.tsx`, `firestore-access-requests-rules.test.ts`. Google y autorización activa separados. |
| Aislamiento multiusuario | IMPLEMENTED | `src/lib/firestore/user-paths.ts`, `firestore.rules` (`usuarioPropietarioAutorizado`, cierre por defecto), `firestore-rules.test.ts` y suites de consultas/reglas. No habilita acceso financiero transversal a administradores desde el cliente. |
| Ingresos y ciclos | IMPLEMENTED | `useIncomeData.ts`, `useIncomeTransactions.ts`, `src/lib/budget/pay-cycles.ts`, `income-config.ts`; `useIncomeTransactions.test.tsx`, `budget-periods.test.ts`. Ingresos recibidos/proyectados/cancelados y ciclos; predeterminados financieros en cero. |
| Compromisos fijos | IMPLEMENTED | `useFixedCommitments.ts`, `useBudgetData.ts`, `fixed-commitments.ts`, `expense-account/fixed-reserves.ts`; `useFixedCommitments.test.ts`, `expense-account.test.ts`. Reserva por quincena, parcial completo reservado y solapamiento por tarjeta. Ver F-05 para reglas de edición. |
| Gastos variables | IMPLEMENTED | `useBudgetData.ts`, `VariableMovementForm.tsx`, `VariableMovementsSection.tsx`, `useBudgetSummary.ts`; suites `calendar-budget`, `carry-over` y reglas financieras. |
| Categorías configurables | IMPLEMENTED | `useCardCategories.ts`, `card-categories.ts`, `CardCategoriesManager.tsx`, `firestore-card-categories-rules.test.ts`. Categorías de tarjeta configurables, vínculo opcional a comida/gas y comentario; no es un catálogo arbitrario de presupuestos variables. |
| Gestión de tarjetas | IMPLEMENTED | `useCreditCards.ts`, `CreditCardForm.tsx`, `CreditCardsModal.tsx`, `credit-cards/aggregate.ts`; `firestore-credit-cards-rules.test.ts`, `credit-card-aggregate.test.ts`. Configuración, saldo base, activación y parámetros. |
| Transacciones pendientes y contabilizadas | PARTIALLY IMPLEMENTED | `types.ts`, `budget-data-normalizers.ts`, `useBudgetData.ts`, `credit-cards/summary.ts`, formulario y badges; `useCreditCardSummaries.test.ts` y `.edge.test.ts`. Saldo oficial separado y cambio de estado mediante edición auditada del mismo ID. Faltan métricas visibles de pendientes/proyección por tarjeta y total agregado; reserva contradice regla (F-01). No hay acción separada de confirmación en un clic. |
| Ventanas de pago de tarjeta | IMPLEMENTED | `credit-card-payment-calendar.ts`, `credit-cards/payment-coverage.ts`, `summary.ts`; pruebas del calendario, cobertura y resúmenes. Ventana cinco días antes del corte, principal y adicional; push no es equivalente (F-03). |
| Pagos desde cuentas externas | PARTIALLY IMPLEMENTED | `payment-origin.ts`, formulario, `expense-account/summary.ts`, API de recalibración, exportación; `payment-origin.test.ts`, reglas y formulario. Contabilizados reducen deuda sin egreso operativo; un pago externo pendiente aún entra en reserva (F-02). No administra saldo externo. |
| Cuenta bancaria operativa | IMPLEMENTED | `useExpenseAccount.ts`, `expense-account/{summary,ledger,utils}.ts`, `ExpenseAccountCard.tsx`; `expense-account.test.ts`. Efectivo separado de deuda, movimientos manuales y ledger. |
| Recalibración bancaria | IMPLEMENTED | `src/app/api/account/expense/route.ts`, `reconciliation.ts`, `BankReconciliation.tsx`; `expense-account-consistency.test.ts`, `reconciliation.test.ts`. Fotografía transaccional con IDs incluidos; conciliación visual temporal, no un archivo persistido de conciliaciones. |
| Dinero disponible real | REQUIRES REVIEW | `expense-account/summary.ts`, `fixed-reserves.ts`, conexión de resúmenes en `BudgetContent.tsx`; `expense-account.test.ts`, `savings-goals.test.ts`. Fórmula, quincena, déficit y ahorro existen; entrada `montoReservarCuenta` arrastra F-01/F-02. |
| Proyecciones financieras | IMPLEMENTED | `cash-flow-projection.ts`, `CashFlowProjection.tsx`, `useIncomeData.ts`; pruebas de dominio/UI. Hasta el próximo cobro, saldo mínimo, pendientes y origen externo; estimación sin movimientos reales ni cargos futuros no registrados. |
| Metas de ahorro | IMPLEMENTED | `savings-goals.ts`, `useSavingsGoals.ts`, `SavingsGoals.tsx`, reglas `metasAhorro`; pruebas de dominio/hook/UI/reglas. Reservas sin dinero nuevo, liberar antes de archivar, archivadas inmutables y disponible oculto si falla carga. |
| Edición de movimientos | IMPLEMENTED | `useBudgetData.actualizarMovimiento`, edición de pago fijo, `useIncomeTransactions.ts`, `useExpenseAccount.ts`, formularios; pruebas de historial y formulario. Conserva ID y creación en flujos auditados. |
| Papelera y restauración | IMPLEMENTED | `src/lib/movement-trash/{server,client}.ts`, API `movements/trash`, `MovementTrash.tsx`; pruebas de cliente/UI/emulador. Copia y borrado atómicos, restauración exacta, bloqueo tras recalibraciones incompatibles; sin purga automática. |
| Exportación de movimientos | IMPLEMENTED | `src/lib/export/{repository,csv,client}.ts`, API `export/movements`, `ExportMovements.tsx`; pruebas unitarias/UI/emulador. CSV detalle/resumen, 366 días máximo, protección de fórmulas; no genera `.xlsx`. |
| Notificaciones push | PARTIALLY IMPLEMENTED | `usePushNotifications.ts`, `src/lib/push/`, API de push/cron, `public/firebase-messaging-sw.js`, `push-evaluation.test.ts`. Entrega, deduplicación y reintentos existen; saldos de alertas no respetan pendientes ni cargos fijos (F-03). Entrega real no probada. |
| Historial financiero atómico | IMPLEMENTED | `history/client-writes.ts`, `history/server.ts`, `history/read.ts`, `ChangeHistory.tsx`; `client-writes.test.ts`, `change-history.test.ts` y UI. Flujos de app guardan evento con mutación; no reconstruye pasado ni audita categorías de tarjeta. No es obligatorio para toda escritura aceptada por reglas (F-06). |
| Registros de auditoría inmutables | IMPLEMENTED | `firestore.rules`, bloque `historialCambios`: `allow update, delete: if false`, UID/fecha/imágenes comprobados; `change-history.test.ts` rechaza falsificación, replay y modificación. Inmutabilidad frente al SDK cliente; Admin privilegiado puede modificarlos. No equivale a almacenamiento WORM ni a integridad criptográfica. |

## Hallazgos y trabajo priorizado

No se confirmó un P0 en el alcance revisado. Esto no sustituye una auditoría de seguridad exhaustiva ni certifica producción. No se implementó ninguna corrección de esta lista.

| ID | Prioridad | Hallazgo, evidencia e impacto | Próxima tarea y regresión requerida |
| --- | --- | --- | --- |
| F-01 | P1 | `credit-cards/summary.ts:357` calcula `max(reservaContabilizada + totalCargosPendientes, pagosPendientes, 0)`. Una compra pendiente reduce disponible incluso fuera de ventana. `useCreditCardSummaries.test.ts` espera reserva 25 para una compra pendiente 25 fuera de ventana. Contradice AGENTS §§17/34; el texto del formulario también promete incluirla en Comprometido. | Corregir la reserva de compras pendientes según la regla existente, preservando saldo oficial/proyectado y la semántica separada de pagos pendientes. Actualizar expectativas incompatibles y cubrir el flujo resumen → cuenta → disponible dentro/fuera de ventana y al contabilizar. No cambiar silenciosamente la regla para justificar el código. |
| F-02 | P1 | La misma reserva usa todos los `pagosPendientes`, sin consultar `origenFondos`. Un pago pendiente externo puede inmovilizar efectivo operativo aunque `payment-origin.ts` lo excluya del ledger y la recalibración. `payment-origin.test.ts` no sustituye una prueba de reserva externa pendiente. | Separar origen en reserva; probar externo/propio, pendiente/contabilizado, legado y transición de estado sin duplicar salidas. |
| F-03 | P1 | `push/repository.ts:cargarDatosTarjetas` consulta tarjetas, gastos y pagos, sin `pagosFijos`; `normalizarMovimientoTarjetaPush` ignora `estadoTarjeta`. `prepare-alerts.ts` pasa esos movimientos a un cálculo independiente. Puede avisar por compras pendientes, considerar pagos pendientes como cobertura y omitir deuda fija cargada a tarjeta. | Alinear los datos/cálculos push con el dominio oficial. Añadir casos de pendientes, contabilización, cargos fijos, principal/adicional y paridad con UI en `push-evaluation.test.ts`; no enviar notificaciones reales en tests. |
| F-04 | P1 — RESUELTO en TASK-002 | Se reprodujeron los 44 diagnósticos originales y se corrigió únicamente el tipado de cinco archivos de pruebas. `npm run typecheck` ejecuta `tsc --noEmit` con cero diagnósticos, sin exclusiones ni cambios a configuración estricta. | Resolución y validación detalladas en TASK-002, abajo. Mantener este comando en la validación habitual; automatizar CI sigue pendiente en F-09. |
| F-05 | P1 | `firestore.rules`, `pagosFijos`: create llama `tarjetaIdUsuarioValido`, update solo llama `pagoFijoValido`. Este último comprueba texto/estado, no existencia de tarjeta del propietario. Una edición cliente puede introducir una referencia inexistente en su propio registro. No demuestra acceso a datos de otro UID. | Igualar validación de referencias de create/update; añadir pruebas adversariales de edición con tarjeta ajena/inexistente y propia válida. Revisar además existencia del compromiso referenciado. Requerirá reglas, emulador y aprobación Firebase por separado. |
| F-06 | P2 | El historial es atómico en helpers, pero las reglas financieras no exigen un evento por cada mutación: permiten escrituras/borrados directos autorizados sin historial ni papelera. Además, tarjetas, compromisos, configuración e ingresos tienen create/update compartidos sin imponer conservación universal de `creadoEn`. Las entradas existentes sí son inmutables para el cliente. | Revisar el nivel de garantía deseado y la compatibilidad con clientes antiguos antes de endurecer reglas o centralizar escrituras. Probar intento de mutación sin evento y cambio de creación por colección. No afirmar auditoría completa ni WORM. |
| F-07 | P2 | `CreditCardsView.tsx` muestra saldo/compras/pagos, pero no consume `comprasPendientes`/`saldoProyectado`; `credit-cards/aggregate.ts` carece de total pendiente. El historial sí muestra badges; la edición confirma estado sin acción separada. | Completar presentación actual/pendiente/proyectado y agregado; añadir cobertura de UI y de edición de estado sobre el mismo ID con historial atómico. Confirmación en un clic es una mejora opcional P3. |
| F-08 | P2 | Cálculos/normalización de tarjetas duplicados entre `budget/credit-cards` y `push`; comentarios antiguos de `timeline.ts` dicen que PagoFijo no conserva creación, y sobreviven identificadores históricos 2B. README apuntaba al hook como cálculo principal y AGENTS ordenaba reconstruir trabajo existente. | Mantener inventario/roadmap y, en tarea separada, revisar extracción compartida con pruebas de paridad. Este cambio documental solo corrige instrucciones y referencias; no refactoriza. |
| F-09 | P2 | No se encontró configuración CI versionada ni suite E2E de navegador; varios tests de UI/hook simulan React/Firebase. Pasar tests no prueba login real, interacciones completas, múltiples pestañas ni entrega real push. | Definir validación automatizada y pruebas integrales priorizando sesión/aislamiento, edición de estado, recalibración, ahorro y recuperación. Evaluar capacidades existentes antes de añadir dependencias. |
| F-10 | P2 | No se verificó qué reglas están publicadas. README anterior anunciaba requisitos de publicación para origen externo, ahorro e historial; `firebase.json` no define destino y no hay `.firebaserc`. El service worker y rewrite contienen proyecto explícito. El build requiere acceso a Google Fonts. | Verificar despliegue/destino en una tarea autorizada, revisar recursos previos pendientes y documentar reproducibilidad del build. No desplegar desde la auditoría. |

Orden sugerido tras resolver F-04: F-01/F-02, F-03 y F-05 como correcciones independientes P1; continuar con garantías F-06 y presentación F-07. No se requiere una migración para interpretar movimientos antiguos sin estado (`contabilizada`) ni sin origen (`cuenta_gastos`). Ningún hallazgo autoriza alterar reglas de negocio, migrar datos o desplegar recursos.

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

## Límites y publicación

No se inspeccionaron secretos ni datos financieros de producción; tampoco reglas desplegadas, configuración remota, estado real de Vercel/cron, permisos de cuentas de servicio o entrega push real. La inspección estática identifica riesgos, no mide incidentes ni prueba explotación en producción.

TASK-001, exclusivamente documental, no requiere publicación Firebase, índices ni migraciones. No es posible confirmar o descartar publicaciones pendientes de tareas anteriores sin revisar el entorno remoto con autorización. Cualquier cambio futuro a reglas seguirá la aprobación de AGENTS §22 y `npm run deploy:rules -- --project <proyecto-verificado>`.

TASK-002 tampoco requiere publicación Firebase: solo cambia pruebas, un comando de validación y documentación. No modifica reglas, índices o configuración Firebase.

Próxima tarea recomendada: **corregir la reserva de compras pendientes (F-01)** conforme a las reglas existentes, revisando también el caso de pagos externos pendientes (F-02) en su alcance acordado. No se inició esa tarea. Commit y push requieren aprobación explícita del usuario.
