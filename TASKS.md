# Registro operativo de desarrollo

Este archivo es la fuente autoritativa del estado de tareas. Última revisión: **2026-12-09**. Los hallazgos y prioridades estratégicas viven en [ROADMAP.md](ROADMAP.md); las reglas permanentes y financieras en [AGENTS.md](AGENTS.md). El modo continuo autoriza implementación secuencial del backlog, manteniendo validación por tarea y aprobaciones independientes de publicación.

## Estado actual

- **Último baseline publicado:** TASK-009, implementación `b8fb7f9666c4fffaab1731aa162b2e3d17610c86` en `origin/test/ci-and-financial-e2e`, push/hash remoto exacto verificados; validación local completa preservada, CI alojada aún no verificada.
- **Modo continuo:** pausa solicitada por el usuario tras terminar las publicaciones autorizadas de TASK-009/cierre y documentación separada. No iniciar TASK-010. Git autorizado para estos alcances y sus cierres; no Firebase, Vercel, producción ni main.
- **Tarea actual:** TASK-009 COMPLETED en Git; cierre documental autorizado en publicación. Después, únicamente optimización de flujo y registros documentales solicitados; no nueva implementación.
- **Última tarea validada/completada en Git:** TASK-009: 482 unitarias/38 archivos, 513 Firestore/20 archivos, 4 E2E Chromium, typecheck0, lint/build/artefactos/diff correctos. Git y validación local no acreditan CI alojada ni producción.
- **Punto de reanudación:** TASK-010 PLANNED, dependencias TASK-008/TASK-009 COMPLETED; especificar desde evidencia al reanudar explícitamente, después TASK-012 con decisiones materiales previas. No iniciar ahora.
- **Tareas BLOCKED:** TASK-PUB-007, faltan autorizaciones/evidencia de integración a main, Vercel, actualización de clientes y activación. Dependencia de implementación TASK-007 completada.
- **Publicación Git pendiente:** cierre TASK-009 autorizado y documentación separada de optimización/backlog autorizada. Implementación TASK-009 ya publicada/verificada.
- **Publicación Firebase pendiente:** transición y activación definitiva TASK-007, PENDING_APPROVAL, coordinadas por TASK-PUB-007 según docs/AUDIT-ROLLOUT.md. Sin aprobación nueva ni ventana iniciada. TASK-008 y este registro: NOT_REQUIRED.
- **Clientes en producción:** contrato v1 NO VERIFICADO; marcadores locales no acreditan despliegue ni flujos.
- **Auditoría obligatoria en producción:** NO ACTIVADA/VERIFICADA; último release registrado corresponde a TASK-011. No se ha repetido comprobación remota Firebase en esta sesión.
- **Cambios locales:** únicamente este cierre TASK-009; código validado publicado sin cambios. Documentación nueva se preparará en rama separada.

## Estados y operación

| Estado | Significado |
| --- | --- |
| PLANNED | Trabajo identificado; requisitos o aceptación aún incompletos. |
| READY | Objetivo, alcance, requisitos y aceptación definidos; revisar dependencias antes de ejecutar. |
| IN_PROGRESS | Implementación iniciada. |
| BLOCKED | Una condición concreta impide progresar; registrar condición y desbloqueo necesario. |
| VALIDATION_FAILED | Hay implementación, pero falló una validación requerida; registrar comando/error. |
| VALIDATED | Implementación y validación requerida completas; puede esperar autorización Git. |
| COMPLETED | Implementación validada, comprometida y subida con éxito; registrar hash y evidencia remota. |
| CANCELLED | Retirada explícitamente del plan por el usuario. |

La preparación (`READY`) no sustituye dependencias. Por defecto, una dependencia se satisface con `COMPLETED`; trabajar sobre una dependencia solo `VALIDATED` requiere autorización explícita del usuario y registrar su parche/contexto local. El modo continuo proporciona autorización permanente para especificar e implementar **una tarea a la vez**, respetando el ciclo y las pausas siguientes. Si la candidata está `PLANNED`, derivar requisitos técnicos y aceptación del roadmap, AGENTS, código vigente y reglas existentes; marcar READY únicamente cuando sea suficiente. No inventar reglas financieras ni pedir un prompt nuevo por una definición técnica que pueda deducirse con evidencia.

### Flujo continuo autorizado

1. Leer los cinco documentos de desarrollo, verificar Git y elegir la próxima candidata con dependencias satisfechas.
2. Si está PLANNED, definir objetivo, alcance, requisitos técnicos, regresiones y aceptación desde evidencia. Si queda una decisión financiera/material de negocio que no puede deducirse, documentarla y consultar; de lo contrario pasar a READY sin otro permiso de inicio.
3. Crear una rama dedicada desde la última implementación validada que incluya las dependencias completadas. Preservar trabajo ajeno; no comenzar si quedan decisiones de publicación o cambios pendientes que se mezclarían con la tarea nueva.
4. Marcar IN_PROGRESS, inspeccionar e implementar el cambio acotado. Ejecutar typecheck completo, pruebas unitarias, emulador cuando corresponda, lint, build y diff; corregir fallos introducidos y registrar los preexistentes por separado. No declarar VALIDATED si faltan comprobaciones requeridas.
5. Actualizar TASKS/ROADMAP/CHANGELOG y documentación relevante con resultados y límites; marcar VALIDATED, informar concisamente en español y pedir aprobación de commit/push. No comenzar la siguiente tarea mientras se espera.
6. Tras autorización Git, publicar solo la tarea aprobada, verificar hash remoto y registrar COMPLETED. La misma autorización cubre el commit/push documental de cierre limitado a esa tarea; no pedir aprobación adicional ni incorporar cambios independientes.
7. Seguir por separado la aprobación Firebase de AGENTS §22 si corresponde. Resueltas las decisiones de publicación y con el working tree listo, comenzar automáticamente la siguiente candidata. Si se rechaza Git, conservar los cambios y pausar para no mezclar tareas ni perder historia de dependencias.

Pausar únicamente por aprobación Git necesaria (incluido seguimiento), aprobación Firebase necesaria, una decisión material financiera/de negocio indeterminable, un bloqueo técnico que no pueda resolverse con seguridad, todas las tareas elegibles completadas o pausa explícita del usuario. La configuración inicial se detiene para pedir la publicación de TASK-MGMT-001; no inicia TASK-004 antes de resolver esa publicación y su seguimiento.

Firebase se registra por separado con `NOT_REQUIRED`, `PENDING_APPROVAL`, `PENDING_DEPLOYMENT`, `DEPLOYED` o `DEPLOYMENT_FAILED`. En tareas `PLANNED`, `NOT_REQUIRED` significa que **actualmente no hay recursos implementados pendientes**, no que se haya decidido el alcance futuro de Firebase. Cuando aparezcan cambios que requieran publicación, actualizar el campo, registrar recursos/proyecto verificado y seguir AGENTS §22. Solicitar aprobación solo después de validar; `PENDING_DEPLOYMENT` exige aprobación explícita previa, `DEPLOYED` exige resultado comprobado. Git y Firebase no se autorizan mutuamente.

No incrustar un hash futuro en su propio commit. Tras verificar el push, guardar el hash de implementación en un seguimiento documental limitado a esa tarea, incluido en la aprobación Git de implementación. Verificar ese seguimiento en remoto sin generar una cadena infinita de autorreferencias.

## Índice de tareas

| ID | Título | Prioridad | Estado | Hallazgo | Dependencias |
| --- | --- | --- | --- | --- | --- |
| TASK-001 | Project baseline audit and documentation | P1 | COMPLETED | Baseline (sin ID F) | Ninguna |
| TASK-002 | TypeScript baseline stabilization | P1 | COMPLETED | F-04 | TASK-001 |
| TASK-003 | Correct pending credit-card purchase reservations | P1 | COMPLETED | F-01 | TASK-002 |
| TASK-004 | Correct external pending-payment reservations | P1 | COMPLETED | F-02 | TASK-003 |
| TASK-005 | Correct push notification financial calculations | P1 | COMPLETED | F-03 | TASK-004 |
| TASK-006 | Validate credit-card ownership in fixed-payment edits | P1 | COMPLETED | F-05 | TASK-005 |
| TASK-011 | Independent Credit Card Payment and Bank Settlement States | P1 | COMPLETED | Requisito del usuario, sin ID F nuevo | TASK-006 |
| TASK-007 | Strengthen financial audit guarantees | P2 | COMPLETED | F-06 | TASK-011 |
| TASK-PUB-007 | Coordinated production activation of mandatory financial audit | P2 | BLOCKED | F-06 (publicación, sin nuevo hallazgo) | TASK-007 |
| TASK-008 | Display pending and projected card amounts | P2 | COMPLETED | F-07 | TASK-007 |
| TASK-009 | Continuous integration and end-to-end testing | P2 | COMPLETED | F-09 | TASK-008 |
| TASK-010 | One-click pending transaction confirmation | P3 | PLANNED | F-07 (mejora opcional P3 del mismo hallazgo) | TASK-008, TASK-009 |
| TASK-012 | Credit Card Installment Plans | P1 | PLANNED | Requisito del usuario, sin nuevo ID F | TASK-007, TASK-008, TASK-009, TASK-011 |
| TASK-MGMT-001 | Persistent development task management | P2 | COMPLETED | Gestión solicitada; sin ID F | Ninguna |

La prioridad P2 de TASK-MGMT-001 es una clasificación operativa documental, no un nuevo hallazgo del roadmap. F-08 (deuda técnica) y F-10 (verificación de despliegues) permanecen en el roadmap sin una tarea de implementación asignada; no se crean IDs financieros nuevos.

## TASK-001

- **Título / prioridad / estado:** Project baseline audit and documentation / P1 / COMPLETED.
- **Hallazgos / dependencias:** Baseline, sin identificador F propio / ninguna.
- **Objetivo:** establecer inventario y arquitectura comprobados, y sincronizar instrucciones/documentación.
- **Alcance:** AGENTS, README, ROADMAP y CHANGELOG; inspección local y validación, sin correcciones de producción.
- **Requisitos:** verificar Git, implementación y pruebas; conservar reglas financieras, compatibilidad y aprobaciones; documentar riesgos y ramas dedicadas.
- **Aceptación:** inventario con evidencia, riesgos priorizados, documentación revisada y fallos preexistentes separados. No exigía corregir los errores TypeScript detectados por la auditoría.
- **Validación requerida y resultado:** TypeScript completo ejecutado (44 diagnósticos preexistentes documentados); 397 unitarias y 433 de emulador pasan; lint/build/diff correctos. Véase la sección histórica de TASK-001 en ROADMAP.
- **Git:** rama de trabajo original `docs/project-baseline-audit`; commit documental `ef14d11d683cbbc12dde74cd1b6114b51693ec5e`, creado y subido en `fix/typescript-test-baseline`.
- **Evidencia:** `git show ef14d11`, ancestro de `9bce734`; `git ls-remote --heads origin fix/typescript-test-baseline` confirmó `9bce734565dc659fd1b7367ef87b9bb35e0a85b9` en esta revisión. No se infiere merge a main.
- **Firebase:** NOT_REQUIRED.
- **Limitaciones:** auditoría no certifica producción ni corrige hallazgos; el fallo TypeScript fue resuelto después en TASK-002.
- **Fecha de finalización verificada:** 2026-12-08; commits y subida confirmados en esta fecha, sin atribuir una hora remota de publicación.

## TASK-002

- **Título / prioridad / estado:** TypeScript baseline stabilization / P1 / COMPLETED.
- **Hallazgos / dependencias:** F-04 / TASK-001.
- **Objetivo:** restaurar comprobación completa de tipos sin alterar producción o reglas financieras.
- **Alcance:** cinco archivos de pruebas, script `typecheck` y documentación.
- **Requisitos:** corregir capturas React, parámetros opcionales, cliente Firestore y fixture incompleto; no suprimir errores, excluir tests, debilitar aserciones ni cambiar modo estricto.
- **Aceptación:** cero diagnósticos, suites completas y lint/build/diff correctos; sin reducción de cobertura ni cambios de comportamiento.
- **Validación requerida y resultado:** `npm run typecheck` 0; `npm test` 397/33 archivos; `npm run test:rules` 433/19; `npm run lint`, `npm run build`, `git diff --check` pasan. Detalle en ROADMAP.
- **Git:** `fix/typescript-test-baseline`; commit `9bce734565dc659fd1b7367ef87b9bb35e0a85b9`; upstream `origin/fix/typescript-test-baseline`.
- **Evidencia:** historial local y hash remoto confirmado con `git ls-remote` en esta revisión; incluye el commit de TASK-001.
- **Firebase:** NOT_REQUIRED.
- **Limitaciones:** hallazgos financieros restantes fuera del alcance; build requiere fuentes de Google; no implica despliegue de la app.
- **Fecha de finalización verificada:** 2026-12-08.

## TASK-003

- **Título / prioridad / estado:** Correct pending credit-card purchase reservations / P1 / COMPLETED.
- **Hallazgos / dependencias:** F-01 / TASK-002.
- **Objetivo:** que una compra pendiente no modifique reserva bancaria ni disponible real, conservando importes pendientes/proyectados explícitos.
- **Alcance:** clasificación/resumen/timeline de tarjetas, explicación del formulario, regresiones y documentación. Excluye F-02/F-03, reglas de seguridad, nuevas funciones UI y consumo variable.
- **Requisitos:** excluir compras pendientes de saldos oficiales, compras contabilizadas, corte, cobertura principal/adicional y reservas; conservar históricos sin estado como contabilizados; al contabilizar aplicar una vez. Preservar quincena y reservas fijas completas, solapamiento por tarjeta, recalibración, ahorro, ventanas, déficits e historial atómico.
- **Aceptación:** ejemplos A/B derivados: banco 2000 en ambos; reserva 100/175, comprometido 450/525 y disponible 1550/1484; 16 escenarios requeridos cubiertos, sin migraciones ni cambio de reglas.
- **Validación requerida y resultado:** `npm run typecheck` y comprobación sin caché 0; unitarias 417/34 archivos (+20); emulador 435/19 (+2); lint/build/diff pasan. Pruebas en `src/lib/budget/__tests__/pending-card-reservations.test.ts`, dos suites de resúmenes, `change-history.test.ts` y `movement-trash.test.ts`. Resultados registrados en ROADMAP/CHANGELOG y ejecutados antes de esta tarea documental sobre los mismos archivos de código/pruebas.
- **Git:** rama `fix/pending-card-reservations`, base `9bce734565dc659fd1b7367ef87b9bb35e0a85b9`; commit `a7acf956b0d8d26cc1a8b002548f6cdf330e8efc` (`fix: exclude pending card purchases from bank reservations`), 13 archivos propios de TASK-003; upstream `origin/fix/pending-card-reservations`. Se excluyó la gestión independiente de TASK-MGMT-001 restaurando las copias documentales previas a esa tarea para el staging. No hubo merge a main ni Firebase.
- **Evidencia:** `git push --set-upstream origin fix/pending-card-reservations` terminó correctamente; `git ls-remote --heads origin fix/pending-card-reservations` devolvió exactamente `a7acf956b0d8d26cc1a8b002548f6cdf330e8efc` el 2026-12-08. El commit contiene la eliminación de `totalCargosPendientes` de la reserva, helper, regresiones y documentación de la incidencia `.next` pendiente de investigación.
- **Firebase:** NOT_REQUIRED; no cambia reglas, índices o configuración Firebase.
- **Limitaciones:** F-02/F-03 permanecen abiertos. **Incidencia pendiente de investigación:** copias idénticas `cache-life.d 2.ts`, `routes.d 2.ts` y `validator 2.ts` en `.next/types` provocaron TS6200/TS2300; se preservaron fuera del repositorio y se repitió TypeScript correctamente. Su origen/recurrencia no se determinó. No se cambió configuración ni se excluyeron archivos para ocultarla. El registro operativo actualizado sigue local hasta que se autorice la gestión documental pendiente.
- **Fecha de validación:** 2026-12-08. **Fecha de finalización verificada:** 2026-12-08, después del push y comprobación remota.

## TASK-004

- **Título / prioridad / estado:** Correct external pending-payment reservations / P1 / COMPLETED.
- **Hallazgos / dependencias:** F-02 / TASK-003 COMPLETED.
- **Objetivo y alcance:** excluir pagos externos pendientes de la reserva operativa, conservándolos en pendientes y proyección; sin tocar persistencia, ventanas, push ni reglas.
- **Requisitos:** reutilizar `pagoTarjetaSaleDeCuenta`, aplicar filtro solo al importe pendiente reservado. Deuda contabilizada exigible permanece reservada hasta contabilización; históricos sin origen siguen siendo operativos. Mantener saldo bancario, ahorro, fijos, solapamiento y F-01.
- **Aceptación:** externos fuera de ventana reserva 0; dentro de ventana reserva deuda exigible 100 aunque pago externo pendiente sea 150; contabilización externa elimina deuda sin egreso bancario; mezclas propios120/externos300 reservan120, pendientes totales420; tarjeta ajena no aporta reserva. Ningún cambio de reglas de negocio adicional.
- **Validación requerida:** typecheck, suites unitarias/emulador completas, lint, build y diff; resultados: cero diagnósticos; 423 unitarias/34 archivos; 435 de Firestore/19 archivos; ESLint/build/diff correctos. No se requiere Firebase.
- **Git:** `fix/external-pending-payment-reservations`, base `435615966af9fcfabd9403e5a8f7c2bf7291280d`; commit `2d3c17802a5de0606f8e17c8777d36437c64ab86`, confirmado con `git ls-remote --heads origin fix/external-pending-payment-reservations`; upstream configurado. Registro de cierre publicado bajo la misma autorización.
- **Firebase:** NOT_REQUIRED.
- **Limitaciones:** F-03 y demás hallazgos siguen abiertos; investigación `.next` pendiente. Política Git de cierre actualizada por instrucción del usuario en esta modificación documental.
- **Fecha de finalización:** 2026-12-08, implementación publicada y comprobada en remoto.

## TASK-005

- **Título / prioridad / estado:** Correct push notification financial calculations / P1 / COMPLETED.
- **Hallazgos / dependencias:** F-03 / TASK-004 COMPLETED.
- **Objetivo:** paridad de datos financieros oficiales para recordatorios de tarjeta.
- **Alcance:** `push/repository.ts` y regresiones de emulador; sin rediseñar entrega/deduplicación o consumo variable.
- **Requisitos:** excluir compras y pagos explícitamente pendientes usando normalización/definición central del dominio; legacy sin estado sigue contabilizado. Cargar pagos fijos con método tarjeta, ID prefijado y orden conservador de inicio de día igual al timeline oficial. Otros métodos no generan deuda de tarjeta.
- **Aceptación:** saldos y cobertura push coinciden con dominio UI en casos posted/pending/legacy; pagos pendientes no cubren principal; compras pendientes no originan alertas; fijos contabilizados sí originan deuda/adicional; no duplicar notificaciones ni enviar mensajes reales en pruebas.
- **Validación requerida:** typecheck, unitarias y emulador completos, lint, build y diff. Resultados: typecheck 0; 423 unitarias/34 archivos; 444 Firestore/19 archivos (+9); ESLint, build y diff pasan.
- **Git:** `fix/push-financial-calculations`, base `37b7cab91d9d6d001dbda1434b68c56e18dcdec6`; commit `1bc973e9fc263678e2657dbba34fa15ad6a315ab`, publicado en `origin/fix/push-financial-calculations` y verificado mediante `git ls-remote`; seguimiento autorizado con la implementación.
- **Firebase:** NOT_REQUIRED; no cambian reglas, índices o configuración Firebase. El cambio de API necesita el despliegue habitual de aplicación, no ejecutado en esta tarea.
- **Limitaciones:** cálculos UI/push siguen separados (F-08); esta tarea corrige la selección de datos comprobada en F-03, no una unificación arquitectónica. Entrega FCM real no probada.
- **Fecha de finalización:** 2026-12-08; push remoto verificado.

## TASK-006

- **Título / prioridad / estado:** Validate credit-card ownership in fixed-payment edits / P1 / COMPLETED.
- **Hallazgos / dependencias:** F-05 / TASK-005 COMPLETED; cierre remoto `1f166c17bbc2e6e9d7d9c0a337c91b0c0f4b6beb` verificado después de reintentar timeout.
- **Objetivo:** exigir tarjeta perteneciente al usuario al editar pagos fijos, igual que al crear.
- **Alcance:** una comprobación en update de pagosFijos y ocho regresiones de reglas; sin cambios financieros o validación nueva del compromiso legacy.
- **Requisitos:** reutilizar `tarjetaIdUsuarioValido`, conservar esquema, timestamp de creación, aislamiento, nulabilidad para métodos no tarjeta y pagos legacy sin campos opcionales.
- **Aceptación:** propia existente permite edición y cambio válido a transferencia; ajena/inexistente rechaza sin mutar; banco con referencia inválida rechaza; legacy sin campos opcionales y sin documento de compromiso admite edición; UID ajeno y cambio de creación rechazan.
- **Validación requerida:** typecheck, unitarias y emulador completos, lint, build, diff. Resultados: 423 unitarias, 452 Firestore (+8), TypeScript sin caché 0 tras build, ESLint/build/diff correctos.
- **Git:** `fix/fixed-payment-card-ownership`, base `1f166c17bbc2e6e9d7d9c0a337c91b0c0f4b6beb`; commit `911372725819efa8bcbe17693634353283575141` publicado en `origin/fix/fixed-payment-card-ownership`; `git ls-remote --heads origin fix/fixed-payment-card-ownership` confirmó el mismo hash el 2026-12-08.
- **Firebase:** DEPLOYED; solo `firestore:rules`, archivo completo vigente `firestore.rules`, proyecto `control-gastos-f89e4` coincidente en configuración cliente/Admin. Publicar con `npm run deploy:rules -- --project control-gastos-f89e4` únicamente tras aprobación independiente. Ninguna nueva publicación Firebase de TASK-001 a TASK-005; la comparación remota posterior confirmó que las reglas legacy de ahorro/historial ya coinciden; la publicación posterior incluyó la comprobación de TASK-006 y se verificó por lectura remota.
- **Limitaciones:** referencias huérfanas deberán corregirse a tarjeta válida o método sin tarjeta antes de editar; registros previos no se migran ni borran. Existencia de compromiso referenciado permanece fuera de alcance para preservar legacy. La protección nueva está publicada y verificada.
- **Fecha de finalización:** 2026-12-08 (Git y Firebase verificados).

## TASK-007

- **Título / prioridad / estado:** Strengthen financial audit guarantees / P2 / COMPLETED; implementación Git publicada/verificada, producción pendiente.
- **Hallazgos / dependencias:** F-06 / TASK-011 COMPLETED, Git y reglas publicados/verificados.
- **Objetivo:** impedir mutaciones financieras cliente sin auditoría atómica nueva, verificable e inmutable, y cubrir las operaciones privilegiadas de la aplicación.
- **Alcance:** helpers cliente/Admin, categorías, reparación de snapshots legacy, reglas definitivas/transitorias, preservación de creación, señal de versión y rechazo/recarga, pruebas y guía de rollout. Sin cambiar fórmulas ni estados TASK-011.
- **Requisitos:** documento financiero + evento v1 nuevo + enlace estable por documento en la misma transacción; imágenes originales/finales exactas, UID y ruta propios, timestamp de commit y no reutilización/duplicado. No añadir campos a documentos financieros ni migrar/enmendar pasado. Bloquear borrado financiero cliente en fase definitiva y mantener papelera/restauración Admin atómicas. Proteger creación; revisar límites por operación; no degradar a writes sin auditoría. Auditar cuentas GET de reparación además de PUT/recalibración. Admin directo/credenciales privilegiadas no quedan sujetos a reglas.
- **Aceptación:** contrato válido pasa; sin evento, imágenes falsas, evento anterior/duplicado/ajeno o alteración de creación rechazan sin mutación parcial; historial inmutable; concurrencia/reintentos acotados; legacy editable al primer cambio; categorías iniciales no sobrescritas en concurrencia; eliminación/restauración/recalibración y cuatro combinaciones TASK-011 preservadas. Reglas transitorias permiten protocolo anterior únicamente durante una ventana de cierre explícita. Activación productiva independiente y posterior a verificar aplicación compatible.
- **Validación requerida:** typecheck completo, unitarias, todas las suites de esquema/legacy bajo transición y suite definitiva adversarial por colección, pruebas de rollback Admin, ESLint, build, sincronización de artefactos y diff. Resultados ejecutados: `npm run typecheck` y `npm run typecheck -- --incremental false` 0 diagnósticos; `npm test` 459/36 (+4 respecto TASK-011); `npm run test:rules` 513/20 (+29); `npm run lint`, `npm run build`, `npm run audit:rules:check` y `git diff --check` correctos.
- **Git:** `feat/financial-audit-guarantees`, base `123478dc7c0f57a65563dec2ec6a33fdf683705e`; se preservaron TASKS/ROADMAP locales de la investigación anterior. Commit `2b4af71bc15d5993ba52638cf85919a0a6b918d1` publicado en `origin/feat/financial-audit-guarantees`; `git ls-remote` confirmó el hash exacto el 2026-12-08.
- **Firebase:** PENDING_APPROVAL; implementación de reglas preparadas, publicación trasladada a TASK-PUB-007. Ni transición ni reglas definitivas desplegadas. No se solicita aún activación restrictiva: faltan producción compatible y autorizaciones.
- **Clientes / activación:** aplicación compatible solo local; producción y pestañas actualizadas no verificadas; auditoría obligatoria productiva no activada/verificada. La validación local no cambia estos campos.
- **Limitaciones:** no WORM ni protección frente a credenciales Admin directas; grupos auditados limitados a tres categorías o dos registros con referencias externas. Reordenamiento legacy con empates que requiera más de tres filas se rechaza íntegramente, sin aplicación parcial. Sesiones antiguas sin contrato serán rechazadas al activar reglas finales y deben recargar. No se probó navegador ni cliente real de producción en esta implementación. Incidencia `.next` previa no se oculta ni se considera resuelta.
- **Fecha de finalización:** 2026-12-08, Git verificado; activación productiva separada y pendiente.

## TASK-PUB-007

- **Título / prioridad / estado:** Coordinated production activation of mandatory financial audit / P2 / BLOCKED.
- **Hallazgo / dependencias:** F-06, fase operativa de TASK-007 (sin nuevo ID F) / TASK-007 publicada y verificada. Dependencias externas explícitas: autorización e integración a main, despliegue Vercel autorizado y evidencia de versión servida, actualización de clientes y aprobaciones Firebase por fase.
- **Objetivo:** actualizar la aplicación compatible y activar la auditoría obligatoria en producción sin una excepción indefinida ni publicación restrictiva prematura.
- **Alcance:** comparación read-only de reglas completas y recursos pendientes, reglas transitorias, main/Vercel autorizados, actualización de sesiones, verificación de versión/flujos, reglas definitivas y comprobación remota/funcional; rollback seguro. No implementar otras funciones ni modificar datos financieros reales sin autorización.
- **Requisitos:** seguir [docs/AUDIT-ROLLOUT.md](docs/AUDIT-ROLLOUT.md). Publicar transición solo tras aprobación, con responsable y fecha límite de cierre acordados. Verificar SHA de aplicación, `/api/version` sin caché y marcador HTML; esos marcadores no sustituyen matriz funcional autorizada. Recargar pestañas viejas; no borrar datos ni degradar a writes sin auditoría. Activar reglas definitivas únicamente tras compatibilidad verificada y aprobación Firebase nueva. Rollback mantiene contrato o suspende escrituras; reabrir excepción requiere autorización/ventana explícitas.
- **Aceptación:** evidencia verificable de main/Vercel y clientes compatibles; comparación completa previa; despliegues limitados a recursos aprobados y proyecto verificado; hashes/rulesets coincidentes; cliente v1 permitido y sin auditoría rechazado bajo reglas finales en cuenta/entorno de prueba autorizado. No afirmar protección activa hasta esas comprobaciones. Cerrar la transición; si no es posible, no extenderla tácitamente.
- **Validación requerida:** validaciones TASK-007, `npm run audit:rules:check`, matriz de versión/sesiones/flujos y prueba final permitida/rechazada, resultados de CLI y relectura remota de releases con igualdad de bytes/SHA. No ejecutadas aún las fases productivas.
- **Git:** rama/commit de publicación no creados; definir después de autorizar integración. No hacer merge a main por el modo continuo.
- **Firebase:** PENDING_APPROVAL; únicamente `firestore:rules` en `control-gastos-f89e4`, transición y definitivo como operaciones distintas. Sin índices ni otros recursos. No desplegados.
- **Clientes / activación:** NO VERIFICADOS / NO ACTIVADA_VERIFICADA. Sin ventana transitoria iniciada; responsable/fecha límite pendientes antes de autorizarla.
- **Limitaciones:** requiere autorizaciones/evidencia externa; no bloquea la siguiente tarea de desarrollo TASK-008 cuando TASK-007 esté COMPLETED en Git. TASK-008 conserva dependencia de implementación TASK-007, no de este rollout. No hay aprobación de main/Vercel/Firebase implícita.
- **Fecha de finalización:** no disponible.

## TASK-008

- **Título / prioridad / estado:** Display pending and projected card amounts / P2 / COMPLETED; implementación validada y publicación Git verificada.
- **Hallazgos / dependencias:** F-07 / TASK-007 COMPLETED, commit y cierre remotos verificados; TASK-011 incluida. TASK-PUB-007 no es dependencia de implementación.
- **Objetivo:** mostrar compras pendientes, pagos pendientes de reconocimiento en tarjeta y deuda proyectada separados del saldo oficial, por tarjeta y agregado.
- **Alcance:** agregador puro, conexión BudgetContent y CreditCardsView, regresiones de agregado/UI y documentación. Sin writes, persistencia, reglas, confirmación en un clic ni cambios de fórmula/consumo variable.
- **Requisitos:** usar `comprasPendientes`, `pagosPendientes`, `saldoProyectado` existentes; sumar sus valores por tarjeta con redondeo a centavos, incluyendo la misma lista de tarjetas que los totales oficiales actuales. Deuda proyectada conserva el suelo0 existente por tarjeta y no compensa créditos de otra. Etiquetas explícitas: Compras pendientes; Pagos pendientes en tarjeta; Deuda proyectada. Pagos pendientes se refieren al emisor, no al retiro bancario (puede estar completado); pagos externos mantienen esa misma proyección del emisor, sin efecto bancario. Mostrar crédito a favor oficial como ahora, sin inventar crédito proyectado ni reglas nuevas. Carga/error no muestra cifras parciales como definitivas; pendientes/proyección visibles sin abrir detalles.
- **Aceptación:** ceros/estado vacío; solo pendientes, solo contabilizadas, mezcla, legacy sin estado, múltiples/inactivas, redondeo y crédito/sobrepago; agregado coincide con suma de métricas por tarjeta. Fixture oficial100 + compra pendiente75 muestra100/75/175; al contabilizar muestra175/0/175. Pago pendiente del emisor se presenta como tal aunque el banco ya lo debitó. Carga/error oculta importes; no se añaden acciones ni writes y se conserva contrato v1/rollout separado.
- **Validación requerida:** pruebas de agregado y UI, typecheck completo, unitarias, suite Firestore de ambas fases, lint, build, auditoría de artefactos y diff; resultados: `npm run typecheck -- --incremental false` 0; unitarias473/37 (+14), Firestore513/20 (sin reducción), ESLint/build/artefactos/diff correctos.
- **Git:** rama `feat/pending-projected-card-amounts`, base `66f767f42486851f9eccba65d9427a12300c40b2`; implementación `7a31be615a235a8917a872358b62dcc9e9f13681`, publicada en `origin/feat/pending-projected-card-amounts`; hash exacto verificado con `git ls-remote`. Árbol limpio al empezar.
- **Firebase:** NOT_REQUIRED; no cambia recursos. La transición/activación pendiente de TASK-PUB-007 no se publica al subir esta tarea.
- **Limitaciones:** deuda proyectada existente no expone crédito a favor futuro; la UI lo etiqueta como deuda y conserva crédito oficial aparte. TASK-010 sigue siendo la confirmación en un clic futura, no parte de este alcance.
- **Fecha de validación:** 2026-12-08, repetida el 2026-12-09. **Finalización Git:** 2026-12-09, push y hash remoto verificados.

## TASK-009

- **Título / prioridad / estado:** Continuous integration and end-to-end testing / P2 / COMPLETED; validación local y publicación Git verificadas el 2026-12-09. CI alojada se registra aparte.
- **Hallazgos / dependencias:** F-09 / TASK-008 COMPLETED, implementación `7a31be6`, cierre `986c144`, publicaciones remotas verificadas. Registro TASK-012/reanudación y cierre `2881294` publicados/verificados antes de crear rama con árbol limpio.
- **Objetivo:** validación reproducible en GitHub Actions y navegador real sobre datos sintéticos locales.
- **Plan / archivos afectados:** añadir workflow CI sin secretos/deploys; configuración y runner Playwright; emuladores Auth/Firestore con reglas definitivas y puertos propios; fixtures y escenarios E2E; conexión explícita de SDK cliente/Admin a emuladores bajo guardas demo/loopback/desarrollo. Documentar comandos/límites y resultados en README/ROADMAP/CHANGELOG/TASKS. No alterar modelos financieros, persistencia de producción ni reglas/índices; sin migración.
- **Análisis de dependencias técnicas:** Vitest actual usa entorno node/render estático, no navega UI; no hay runner de navegador ni CI. Se añade solo @playwright/test devDependency, sin actualizar paquetes existentes, para Chromium y artefactos de fallo. Firebase Emulator Suite y Admin existentes cubren auth/datos locales; no añadir proveedores ni sesiones falsas en la aplicación.
- **Requisitos:** CI en PR/push con npm ci, Node22/Java21, checker de artefactos, lint, unitarias, ambas suites de reglas, build y typecheck completo secuencial tras build, E2E Chromium. Sin credenciales reales, datos externos, FCM ni publicación automática. E2E autentica con popup Google emulado, respeta allowedUsers y autorización servidor, usa helpers reales/auditoría definitiva. Runner rechaza destinos distintos del demo/loopback y no reutiliza servidores. Artefactos de diagnóstico ignorados en Git.
- **Aceptación:** ejecutar realmente Chromium contra app+emuladores, con login/autorización/aislamiento, compra pendiente y edición posted mismo ID/creación, estados independientes de pagos/origen externo, ahorro/recalibración y eliminación/restauración auditada; verificar fuente/evento/enlace y dinero derivado, no solo texto renderizado. CI reproduce comandos con fixtures sintéticos y captura fallos sin secretos. Registrar límites: no prueba Google real, navegador Safari ni producción; ejecución alojada Actions requiere publicar TASK-009.
- **Validación requerida y resultados:** nueve guardas pasan; `npm test` 482/38 (473 anteriores conservadas +9), `npm run test:rules` 513/20 (transición/definitivo), `npm run test:e2e` 4/4 Chromium en21.2s, `npm run lint`, `npm run build`, `npm run typecheck -- --incremental false` secuencial después del build, `npm run audit:rules:check` y `git diff --check`: salida0. YAML/orden/permisos CI y lockfile revisados. Fallos intermedios de fixtures/locators/cierre async e informe generado resueltos sin cambiar fórmulas o excluir fuentes/tests. Ejecución alojada de Actions pendiente de publicación; no se confunde con validación local.
- **Git:** rama `test/ci-and-financial-e2e`, base `2881294b201d148d7a5c54b8332f09a07b1c99fa`; implementación `b8fb7f9666c4fffaab1731aa162b2e3d17610c86`, publicada en `origin/test/ci-and-financial-e2e`; push y hash remoto exacto verificados. Cierre incluido en la autorización explícita.
- **Firebase:** NOT_REQUIRED; solo configuración de emuladores locales, sin reglas o índices productivos nuevos. TASK-PUB-007 mantiene activación pendiente y autorizaciones separadas.
- **Limitaciones / finalización:** VALIDATED y COMPLETED en Git el 2026-12-09. CI alojada aún no comprobada; OAuth/FCM reales, Safari y producción no comprobados. Experimento multipestaña emulado mostró cierre de sesión, documentado para investigación independiente en ROADMAP; no forma parte de las cuatro pruebas finales ni existía en el baseline. No iniciar TASK-010/012 hasta publicación/cierre.

## TASK-010

- **Título / prioridad / estado:** One-click pending transaction confirmation / P3 / PLANNED.
- **Hallazgos / dependencias:** F-07, mejora opcional P3 / TASK-008 y TASK-009.
- **Objetivo:** facilitar contabilizar un movimiento pendiente desde una acción directa.
- **Alcance propuesto:** acción de UI reutilizando actualización auditada del mismo ID, sin recrear el movimiento.
- **Requisitos de implementación:** definir ubicación, interacción, errores, concurrencia y comprobaciones de repetición; no rediseñar deuda ni crear otro sistema de confirmación.
- **Aceptación:** pendiente de especificar comportamiento de la acción y sus casos; conservar compatibilidad e historial atómico.
- **Validación requerida:** pruebas de UI/persistencia y E2E acordadas, más comandos completos de AGENTS; sin resultados propios.
- **Git:** rama/commit no creados.
- **Firebase:** NOT_REQUIRED actualmente (sin recursos implementados); reevaluar según alcance.
- **Limitaciones:** dos dependencias, especificación pendiente y prioridad opcional; la edición manual actual ya permite contabilizar.
- **Fecha de finalización:** no disponible.

## TASK-012

- **Título / prioridad / estado inicial:** Credit Card Installment Plans / P1 / PLANNED. Registro solicitado el 2026-12-09; no se inicia implementación ni se declara READY.
- **Objetivo:** registrar y gestionar múltiples planes de financiamiento por tarjeta, con o sin intereses, cargos fijos y calendarios definidos por el emisor.
- **Dependencias de implementación:** TASK-007 (contrato atómico), TASK-011 (estados independientes), TASK-008 (presentación oficial/pendiente/proyectada) y TASK-009 (CI/E2E reproducible). TASK-007/TASK-011 están COMPLETED; TASK-008 solo VALIDATED y TASK-009 PLANNED. No implementar aún sobre dependencias pendientes.
- **Orden e impacto:** cerrar primero TASK-008 y estabilización TASK-009; conservar después TASK-010 antes de TASK-012 como orden operativo propuesto. TASK-010 es mejora opcional, no dependencia financiera estricta; cualquier cambio de orden deberá quedar registrado antes de iniciar. TASK-008 no amplía su parche para cuotas; TASK-009 prepara infraestructura y casos de estados/auditoría existentes, sin exigir pruebas de una función futura; TASK-010 conserva edición del mismo ID y no asigna pagos a planes. TASK-011 se reutiliza sin reacoplar emisor/banco. TASK-PUB-007 no bloquea diseño ni validación local; antes de habilitar escrituras nuevas en producción se deberá coordinar el rollout compatible y sus aprobaciones, sin activar reglas restrictivas prematuramente.
- **Inspección previa y alcance técnico:** revisar el árbol vigente antes de elegir nombres de campos, colecciones o tipos. Evidencia inicial: `types.ts` contiene tarjetas, compras y pagos, sin entidad de plan; `credit-cards/summary.ts` deriva deuda oficial y reserva, `cash-flow-projection.ts` proyecta saldo por tarjeta cerca del corte y retiros pendientes, sin calendario de cuotas. Integrar por dominio → hooks → UI; evaluar cambios en normalización, persistencia, proyección, push, exportación/papelera e historial según referencias afectadas. No recrear los sistemas existentes ni elegir ahora un esquema definitivo.
- **Datos y operaciones requeridas:** principal original financiado, descripción, fecha inicial, número de cuotas, frecuencia y vencimientos; tasa anual aplicable, cargos fijos aplicables, importe y calendario proporcionados por el emisor; coste total estimado, principal restante, progreso de pagos, cuotas restantes y fecha estimada de finalización. Crear múltiples planes, asociar una compra existente o saldo elegible ya contabilizado sin duplicarlo, revisar calendario y próxima cuota, corregir/editar/cancelar registros incorrectos y registrar liquidación anticipada cuando proceda.
- **Modelos a soportar/evaluar:** cuotas sin interés; amortización con tasa anual; cargos periódicos fijos; calendario personalizado del emisor. No imponer una fórmula universal. Los importes y fechas del emisor prevalecerán sobre las estimaciones cuando corresponda, con procedencia explícita y distinción entre costes estimados y cargos efectivamente contabilizados.
- **Invariantes:** convertir una compra o financiar principal ya incluido en el saldo oficial no genera otra deuda. Intereses/cargos futuros estimados no son deuda contabilizada; los cargos reales se registran exactamente una vez. Las cuotas futuras participan en proyecciones sin convertirse en retiros inmediatos ni duplicar la previsión existente del saldo de tarjeta. Reservas usan obligación actual y ventanas existentes, nunca todo el principal por existir un plan. Compras normales y saldos no financiados se conservan. Registrar una cuota no acredita por sí mismo un pago; no inventar asignación automática del pago general entre planes/principal/intereses. Preservar compras pendientes, origen externo y estados independientes de TASK-011, ahorro, fijos, solapamiento por tarjeta, ciclos y frontera/IDs de recalibración bancaria; redondear a centavos sin ocultar déficits.
- **UI a evaluar:** sección de planes en CreditCardsView con creación y asociación a compra/saldo, calendario, principal pendiente, intereses/costes, cuotas completadas/restantes, próxima cuota, corrección y liquidación anticipada. Conservar sistema visual; separar saldo oficial, principal financiado pendiente, obligación de cuota actual, cuotas futuras, cargos estimados y cargos reales contabilizados. No presentar estimaciones como deuda oficial ni disponible bancario.
- **Seguridad y auditoría:** toda mutación financiera debe guardar fuente/evento v1/enlace atómicos mediante helpers de TASK-007; conservar UID, referencias del mismo usuario, creación original, historial inmutable, compatibilidad legacy y autorización servidor. Revisar allowlists, normalizadores, lecturas, creación/edición, restauración y pruebas de reglas de cada dato nuevo. Leer `docs/AUDIT-ROLLOUT.md` antes de cambiar reglas; mantener artefactos transición/definitivo sincronizados y probar ambas fases. Ninguna migración silenciosa ni despliegue autorizado por este registro.
- **Decisiones materiales obligatorias antes de implementar:** (1) criterio verificable de saldo elegible y porción ya financiada, incluido qué hacer con compras pendientes, parcialmente financiadas o posteriormente corregidas; (2) relación entre cuota exigible, mínimo/objetivo de tarjeta y obligación de ventana, y asignación explícita de pagos parciales/generales o externos entre planes y saldo ordinario; (3) convenciones del emisor para tasa anual, periodicidad, fechas, redondeo, cargos y prioridad del calendario informado sobre estimaciones; (4) cómo vincular cargos reales ya registrados sin duplicarlos y medir principal/progreso sin inferirlos solo del importe pagado; (5) tratamiento de liquidación anticipada, intereses/cargos no devengados y cancelación/corrección con cuotas o cargos ya contabilizados. Documentar evidencia y solicitar decisión del usuario sobre lo que no pueda deducirse antes de pasar a implementación. No bloquear TASK-008/009/010 por estas preguntas futuras.
- **Aceptación a concretar en READY:** calendario reproducible según modelo/emisor y ajustes de última cuota; asociación de principal y cargos sin doble contabilización; progreso conciliable con pagos explícitos; UI separada oficial/estimado y próximas obligaciones; ninguna alteración retroactiva de deuda/banco/ahorro ni permisos entre usuarios. No elegir ahora reglas materiales pendientes.
- **Regresiones requeridas para implementación eventual:** sin intereses, con intereses, cargos fijos y calendario personalizado; redondeo/última cuota; varios planes simultáneos; conversión de compras y saldo existente sin deuda duplicada; costes reales frente a estimados; pagos parciales, liquidación anticipada y cambios de estado; pagos externos/liquidación bancaria independiente; ventanas, reservas y disponible; proyecciones sin duplicados; recalibración; documentos históricos y compras pendientes; historial atómico, creación inmutable, rollback/concurrencia y acceso cruzado denegado.
- **Validación requerida:** pruebas focalizadas de dominio/UI/persistencia, E2E sintético sobre infraestructura TASK-009 y suites completas: typecheck sin caché, unitarias, emulador ambas fases, lint, build, checker de reglas y diff. Ninguna prueba de implementación de TASK-012 ejecutada: solo registro documental.
- **Git:** sin rama/commit de implementación. Registro documental preparado en `docs/register-task012-resume`, base `66f767f`; arrastra exclusivamente el parche preexistente de TASK-008 por solicitud de preservarlo. Publicaciones y cierre de cada alcance separados, previa aprobación explícita.
- **Firebase:** NOT_REQUIRED actualmente: registro documental sin recursos nuevos. La futura implementación deberá reevaluar reglas/índices/configuración y recursos pendientes de TASK-PUB-007, verificar proyecto y pedir aprobación independiente tras validar.
- **Limitaciones / finalización:** requisitos materiales pendientes; no hay funcionalidad implementada ni fecha de finalización. Registro no autoriza Git, Firebase, Vercel, merge ni cambios en datos reales.

## TASK-MGMT-001

- **Título / prioridad / estado:** Persistent development task management / P2 (documental) / COMPLETED.
- **Hallazgos / dependencias:** solicitud de gestión, sin nuevo ID F / ninguna. La configuración inicial del modo continuo exige revisar y publicar separadamente esta documentación antes de pasar a TASK-004; TASK-003 ya completada.
- **Objetivo:** permitir retomar el desarrollo leyendo el repositorio, sin conversaciones externas.
- **Alcance:** TASKS, AGENTS, referencias de README/ROADMAP y milestones de CHANGELOG. No modificar archivos de aplicación/pruebas ya validados.
- **Requisitos:** estados solicitados y Firebase separado; diez tareas iniciales y esta tarea documental; verificación de Git/remoto y de hallazgos; flujo continuo persistente para especificar e implementar secuencialmente, sin nuevos prompts salvo decisión material. Aprobación Git por tarea y por commit adicional del registro de cierre, aprobación independiente Firebase, pausa si se rechaza Git y continuación automática solo con decisiones resueltas/árbol listo. Ramas dedicadas e invariantes intactos.
- **Aceptación:** IDs únicos, dependencias existentes y acíclicas, estados respaldados por evidencia, enlaces válidos, resumen coherente, invariantes financieros intactos y fuentes previas preservadas byte a byte.
- **Validación requerida y resultado:** revisión del diff y validación estructural de 11 IDs/registros únicos, dependencias existentes/acíclicas, estados/índice, hallazgos y enlaces; política continua coherente, aprobaciones separadas y condiciones de pausa comprobadas. Comparación con snapshot de entrada e inspección Git confirman solo cinco documentos, sin cambios de aplicación/configuración ni invariantes; `git diff --check` pasa. TASK-003 remoto reconfirmado como `a7acf956b0d8d26cc1a8b002548f6cdf330e8efc`. No se repiten tests/build financieros para esta tarea documental; se conservan 417 unitarias, 435 de emulador y 0 diagnósticos del código validado.
- **Git:** commit `b3786c171ff97b735ba2d2fe64bc0d65ec2237f9` (`docs: establish persistent tasks and continuous development workflow`), cinco documentos, publicado mediante `git push --set-upstream origin docs/persistent-task-management`. `git ls-remote --heads origin docs/persistent-task-management` confirmó exactamente ese hash el 2026-12-08. Registro de finalización preparado localmente; su commit adicional requiere autorización independiente.
- **Firebase:** NOT_REQUIRED.
- **Limitaciones:** publicación principal y cierre verificados (`435615966af9fcfabd9403e5a8f7c2bf7291280d`); configuración inicial resuelta. No hay ninguna tarea READY todavía, pero la autorización continua permitirá especificar la candidata sin otro prompt una vez cerrado el paso inicial. Despliegues históricos no verificados; incidencia de duplicados `.next` pendiente de investigación, sin cambiar configuración para ocultarla.
- **Fecha de validación:** 2026-12-08. **Fecha de finalización verificada:** 2026-12-08, tras comprobar el push remoto.

### Especificación técnica TASK-004 (READY → IN_PROGRESS)

Dependencia TASK-003 publicada; registro MGMT publicado en `435615966af9fcfabd9403e5a8f7c2bf7291280d`, árbol limpio antes de crear `fix/external-pending-payment-reservations`. Filtrar por `pagoTarjetaSaleDeCuenta` solo el importe de pagos pendientes usado como reserva; conservar todos los pagos pendientes para presentación/proyección. Mantener la reserva contabilizada exigible, sin anticipar cobertura por pagos externos pendientes. Históricos sin origen siguen siendo cuenta operativa. Aceptación: externos fuera de ventana no reservan; dentro de ventana conservan deuda exigible; mezclas solo reservan pendientes propios, sin duplicar deuda; transiciones/origen y múltiples tarjetas coherentes. Sin persistencia, reglas, push ni saldo externo nuevos. Validación: typecheck, unitarias, emulador, lint, build y diff completos.

### Política vigente de registro de finalización Git

La política anterior de aprobación separada del registro queda sustituida por instrucción explícita del usuario: cuando autorice commit y push de una implementación validada, esa autorización incluirá su commit documental de finalización, limitado al registro de la misma tarea. Verificar primero el push de implementación, registrar el hash real y publicar ese seguimiento sin otra pregunta; no incluir cambios independientes ni generar cadenas de autorreferencia. Firebase y merge a main mantienen autorizaciones completamente independientes. No se autoriza publicar una implementación antes de la aprobación Git correspondiente.

Validación final TASK-004: 423 pruebas unitarias (+6), 435 Firestore, typecheck 0, ESLint/build/diff correctos. Próxima candidata tras publicar TASK-004: TASK-005/F-03. No se inició. Firebase NOT_REQUIRED.

### Especificación TASK-005 — READY → IN_PROGRESS

Base `37b7cab91d9d6d001dbda1434b68c56e18dcdec6`, dependencia TASK-004 completada/remota y árbol limpio. Rama `fix/push-financial-calculations`. Alcance: carga oficial de tarjetas push excluye compras/pagos pendientes, mantiene legacy contabilizado y añade pagos fijos de método tarjeta como cargos con ID prefijado y orden conservador de inicio de día, igual que timeline oficial. Sin cambio a consumo variable, entrega FCM, deduplicación, calendarios, cuentas, historial o reglas. Aceptación: paridad de saldos entre dominio UI y push para compras/pagos posted/pending/legacy, fijos bancarios/tarjeta, solo pendientes, cobertura principal y adicional; pendientes no generan ni cubren obligación oficial. Validación completa con mensajería simulada.

Validación final TASK-005: 423 unitarias, 444 Firestore (+9), TypeScript 0, ESLint/build/diff correctos. Estado VALIDATED; sin commit propio. Firebase NOT_REQUIRED. TASK-006 no iniciada.

### Especificación TASK-006 — READY → IN_PROGRESS

Rama `fix/fixed-payment-card-ownership`, base `1f166c17bbc2e6e9d7d9c0a337c91b0c0f4b6beb`, TASK-005 y cierre remotos verificados; primer push de cierre tuvo timeout y reintento explícito funcionó antes de editar código. Reutilizar `tarjetaIdUsuarioValido` en update de pagosFijos igual que create. Aceptación: propia existente permite edición; ajena/inexistente rechaza sin mutación; métodos bancarios requieren null y conservan compatibilidad de campos ausentes; cambios de método válidos y aislamiento UID/timestamp siguen protegidos. No exigir existencia de compromiso ni migrar históricos; edición de referencias huérfanas requiere seleccionar tarjeta válida. Validación completa y emulador; publicar exclusivamente reglas en proyecto verificado solo tras aprobación Firebase independiente.

Incidencia local durante validación TASK-006: typecheck ejecutado junto al build encontró TS6053 para `cache-life.d 2.ts`, `routes.d 2.ts`, `validator 2.ts` ausentes en `.next/types`; repetición secuencial sin caché tras build pasó con cero diagnósticos. No se cambió configuración ni se ocultaron fuentes/pruebas. Origen/recurrencia de duplicados sigue pendiente de investigación.

## TASK-011

- **Título:** Independent Credit Card Payment and Bank Settlement States.
- **Prioridad / estado:** P1 / COMPLETED; implementación y validación completas, Git y Firebase verificados.
- **Hallazgos / dependencias:** requisito explícito del usuario, sin identificador F inventado / TASK-006. Se programa después de las correcciones P1 de seguridad y antes de TASK-007; TASK-008, TASK-009 y TASK-010 dependen transitivamente de ella. No reabre F-02 ni sustituye sus garantías sobre pagos externos.
- **Objetivo:** separar reconocimiento del pago por el emisor y liquidación del retiro bancario, que pueden ocurrir en cualquier orden.
- **Alcance:** modelo/normalización/persistencia de pagos, resúmenes oficiales, reservas y efectivo, ventanas/cobertura, proyecciones, recalibración, push, formulario e historial, reglas y auditoría; solo los cambios necesarios para estados independientes.
- **Requisitos de implementación:** inspeccionar primero los campos y capacidades actuales antes de elegir persistencia; no presuponer campos nuevos. Admitir pago de tarjeta pendiente/contabilizado y retiro bancario pendiente/completado, actualizables de forma independiente sobre el mismo documento. Reducir deuda oficial solo al contabilizar en tarjeta y efectivo real solo al completar retiro. Reservar fondos operativos mientras el retiro permanezca pendiente, evitando doble reserva/débito y exigir nuevamente fondos ya debitados. Mostrar ambos estados claramente en formulario/historial. Pagos externos no reservan ni retiran efectivo operativo. Preservar documentos históricos, límites de recalibración, proyecciones e historial atómico/inmutable; revisar reglas, esquemas, normalización, push y todos los resúmenes afectados.
- **Aceptación:** cubrir las cuatro combinaciones de estados; probar pagos parciales/múltiples, transiciones en ambos órdenes, edición de importe, externos, documentos históricos, eliminación/restauración, recalibración, proyecciones y disponible. Verificar que cada importe se reserva o debita exactamente cuando corresponde, sin duplicados; no borrar/recrear pagos para cambiar estados.
- **Validación requerida:** regresiones focalizadas de dominio, persistencia, UI, auditoría y reglas según el modelo elegido; typecheck completo, suite unitaria y emulador completas, ESLint, build y diff. Resultados ejecutados: `npm run typecheck` 0 diagnósticos; `npm test` 455/35 (+32); `npm run test:rules` 484/19 (+32); `npm run lint`, `npm run build` y `git diff --check` correctos. También se ejecutó TypeScript completo sin caché.
- **Git:** rama `feat/independent-card-bank-states`, base `cd309c2390757b926a82739d28a34594abac0201`; dependencia y registro publicados/verificados, árbol limpio al crear rama; implementación `85fb22956a605fc9b94978704869cc1f6bd0dc85`, upstream `origin/feat/independent-card-bank-states`; push y `git ls-remote` confirmaron el hash el 2026-12-08.
- **Firebase:** DEPLOYED: solo `firestore:rules` en `control-gastos-f89e4` para `estadoBanco` y `fechaLiquidacionBanco`; no hay índices ni otros recursos nuevos. Reglas de TASK-006 desplegadas/verificadas, sin otros cambios previos pendientes. Aprobación condicional de TASK-011 satisfecha, comando y lectura posterior correctos; evidencia al final.
- **Limitaciones:** modelo inspeccionado: dos campos nuevos necesarios para separar estado/fecha bancaria; legacy normaliza sin migración. Recalibración lee todos los pagos del usuario para filtrar por fecha bancaria (coste proporcional al historial). Clientes antiguos no muestran las dos dimensiones. No se probó navegador completo ni notificaciones reales. Incidencia de duplicados `.next` sigue pendiente de investigación; esta validación secuencial pasó sin cambiar configuración. TASK-007 a TASK-010 conservan sus alcances y nuevas dependencias.
- **Fecha de finalización:** 2026-12-08, tras verificar Git y Firebase.

### Comparación de reglas desplegadas — TASK-006, 2026-12-08

Consulta de solo lectura a Firebase Rules API del proyecto `control-gastos-f89e4`, release `cloud.firestore`, ruleset `4a92f261-d77e-4773-9952-6d82b793e7ff`, actualizado `2026-11-03T14:16:12.069049Z`. Comparación completa con el archivo local: una sola línea adicional en update de `users/{userId}/pagosFijos/{pagoFijoId}`: `tarjetaIdUsuarioValido(request.resource.data.get("tarjetaId", null), userId)`. No hay otras diferencias pendientes, incluidas reglas previas de ahorro/historial.

Efecto al publicar: rechazar ediciones cliente que dejen tarjeta ajena/inexistente; permitir tarjeta propia válida y métodos sin tarjeta compatibles con legacy. Una referencia huérfana existente deberá corregirse antes de guardar. No migra documentos, no cambia cálculos ni restringe directamente escrituras Admin. Estado en el momento de esa comparación previa: protección aún no publicada (PENDING_APPROVAL). El despliegue y estado actual DEPLOYED de TASK-006 se verifican en la sección siguiente. Publicación Git de TASK-006 y su cierre verificada en `origin/fix/fixed-payment-card-ownership`, HEAD `7d5cae888ff22a02ebb5b67924467e4fa0c3b85b`.

### Publicaciones autorizadas verificadas — 2026-12-08

Registro TASK-011: commit `8c14550adc4a8077435f0fd7676128d2afe87b27` publicado con upstream `origin/docs/register-independent-payment-states`; `git ls-remote` confirmó el hash. Solo TASKS.md y ROADMAP.md.

TASK-006 Firebase: autorización explícita del usuario para publicar exclusivamente reglas en `control-gastos-f89e4`. `npm run deploy:rules -- --project control-gastos-f89e4` terminó con compilación y release correctos. Lectura posterior del release `cloud.firestore`: ruleset `5156459e-6a70-4710-99c4-2fbc6ac83d7c`, updateTime `2026-12-08T19:49:42.001003Z`; `cmp` confirmó bytes idénticos al `firestore.rules` local. No se publicaron índices ni otros recursos, no se modificaron datos ni se hizo merge a main. La comparación anterior es evidencia previa al despliegue; queda sustituida para el estado actual por esta verificación.

### Plan técnico TASK-011 — READY → IN_PROGRESS

No existe estado bancario equivalente: `estadoTarjeta` gobierna deuda y egreso. Añadir `estadoBanco` pendiente/completado y `fechaLiquidacionBanco` nullable (fecha calendario del retiro); sin campos nuevos en compras. Legacy infiere banco pendiente si tarjeta pendiente, completado en otro caso, usando fecha del pago como fecha bancaria. Mantener origen externo fuera de reservas/egresos. Centralizar normalización y predicados en dominio; estado de tarjeta sigue determinando deuda y push. Reserva = retiros operativos pendientes + máximo(deuda exigible menos pagos operativos aún no contabilizados, 0); así pagos ya debitados no piden los mismos fondos. Conservar ventanas y redondeo. Recalibración incluye solo retiros completados por su fecha bancaria; IDs previamente incluidos no se reproducen. Proyección incluye futuros retiros una vez y descuenta cobertura enviada de deuda prevista. Persistir y editar sobre mismo ID con helpers auditados; revisar esquema/rules y probar las cuatro combinaciones, transiciones, importes, externos/legacy, múltiples tarjetas, recalibración, proyección, UI, eliminación/restauración e historial. Ninguna migración ni despliegue de esta implementación sin nueva aprobación. Validación completa al terminar.

### Resultado TASK-011 — validación 2026-12-08

Se implementó el plan de estados independientes. Legacy conserva inferencia desde el emisor; nuevos documentos guardan estado bancario explícito y fecha de retiro. Las cuatro combinaciones con deuda inicial sintética 100, pago 40 y banco 1000 producen: pendiente/pendiente deuda100/banco1000/reserva100; contabilizada/pendiente deuda60/banco1000/reserva100; pendiente/completado deuda100/banco960/reserva60; contabilizada/completado deuda60/banco960/reserva60. Disponible permanece900 antes del ahorro (700 con ahorro200). Las pruebas también cubren sobrepago/crédito, ventanas, múltiples pagos/tarjetas, edición y ambos órdenes, legacy/externos, fechas de recalibración y fotografía, proyección incluso con reconocimiento futuro, formulario, auditoría inmutable y papelera exacta. Se conservan las 423 unitarias y 452 Firestore anteriores sin eliminar ni debilitar aserciones; la única modificación a un helper de test existente precisó su retorno como pago en vez de unión gasto/pago.

Validación final: TypeScript 0; 455 unitarias, 484 Firestore; ESLint y build correctos. Emulador produjo avisos MetadataLookupWarning, con salida0 y todas las pruebas pasando. No se envió FCM real ni se leyeron datos financieros de producción. Cambios de TASK-011 no comprometidos ni desplegados. Próxima candidata tras publicaciones: TASK-007; no iniciada.

### Comprobaciones de publicación TASK-011 — 2026-12-08

Autorización Git explícita para implementación y registro de cierre. Firebase autorizado condicionalmente por el usuario, exclusivamente `firestore:rules` en `control-gastos-f89e4` tras verificar compatibilidad. Lectura remota previa: ruleset `5156459e-6a70-4710-99c4-2fbc6ac83d7c`; coincide byte a byte con las reglas de la base Git `cd309c2390757b926a82739d28a34594abac0201`. El diff completo tiene únicamente los dos campos bancarios opcionales y su validación conjunta de TASK-011. Sin otros cambios pendientes de publicación.

Se compararon los payloads de creación/edición anteriores en useBudgetData y su helper de actualización (conserva campos omitidos). Nueve regresiones adicionales de emulador verifican creación y edición sin campos bancarios (ambos estados de tarjeta y origen ausente/operativo/externo), edición antigua que preserva ambos estados bancarios explícitos y lectura de documento histórico sin ninguno de los estados con actualización normalizada anterior. Reglas aceptan ausencia de ambos campos; no requieren migración. No se hicieron escrituras en producción ni una prueba de navegador sobre el despliegue real: se verificó el contrato de escritura anterior contra las nuevas reglas en emulador.

Caso bancario verificado: deuda100, pago40 con retiro completado y emisor pendiente → deuda oficial100, banco960 y reserva60. Los40 debitados no se vuelven a reservar; proyección también los descuenta una sola vez. Resultados de comprobación: TypeScript0, 455 unitarias, 484 Firestore (nueve más que las475 de la validación anterior), ESLint correcto; build previo correcto sin cambios de código de producción posteriores. `git diff --check` correcto. Todas las condiciones de compatibilidad de reglas comprobadas, sin incompatibilidades detectadas en ese contrato; la versión anterior no presenta los estados independientes, limitación ya documentada.

### Publicación verificada TASK-011 — 2026-12-08

Implementación `85fb22956a605fc9b94978704869cc1f6bd0dc85` (`feat: separate card payment posting from bank settlement`), 24 archivos exclusivos de TASK-011. `git push --set-upstream origin feat/independent-card-bank-states` correcto; `git ls-remote --heads origin feat/independent-card-bank-states` confirmó exactamente ese hash. Cierre documental limitado a esta tarea bajo la misma autorización; no genera seguimiento autorreferencial.

Tras pasar las condiciones explícitas del usuario se ejecutó únicamente `npm run deploy:rules -- --project control-gastos-f89e4`: compilación y release correctos. Lectura posterior del release `cloud.firestore`: ruleset `ecf5f576-ef60-4c74-a5a2-641a30183e28`, updateTime `2026-12-08T20:26:07.831329Z`. `cmp` y SHA-256 confirmaron identidad remota/local: `cb91dcb6643a3c37f85aec01aa3a97e9f201e4a8a80e16761c0d6d00c5029db9`. Firebase DEPLOYED. No se publicaron índices ni otros recursos, no se modificaron datos de producción ni se hizo merge a main. Los apartados previos de validación/autorización son evidencia histórica; este apartado y el resumen reflejan las publicaciones actuales. Próxima candidata TASK-007; iniciar tras publicar este cierre y verificar árbol limpio.

### Investigación TASK-007 — decisión previa a READY

Se comenzó automáticamente tras verificar cierre remoto de TASK-011 `123478dc7c0f57a65563dec2ec6a33fdf683705e` y árbol limpio. Evidencia: `history/client-writes.ts` crea evento con ID aleatorio junto a la mutación; los documentos financieros no enlazan ese ID. `firestore.rules:historialCambios.eventoValido` comprueba imágenes contra `get/getAfter` y prohíbe editar/borrar eventos, pero los bloques financieros no exigen que se cree un evento. Las suites de reglas usan escrituras directas válidas y `change-history.test.ts` demuestra registro directo sin evento y conservación de historial cuando sí se usa helper. Los SDK Admin eluden reglas; papelera/restauración y recalibración tienen auditoría transaccional propia. No se puede afirmar WORM ni cobertura de escrituras de consola/scripts.

Opciones planteadas: (1) auditoría obligatoria verificable en cada mutación cliente, con nuevo contrato y actualización coordinada de aplicación/reglas que rechaza clientes anteriores; (2) compatibilidad gradual, manteniendo explícitamente una ventana sin garantía universal. La elección afecta disponibilidad de escritura y la garantía ofrecida, no se deduce de una corrección técnica aislada. Se mantiene BLOCKED hasta respuesta explícita; no se inventa una política de retiro de clientes ni se despliegan recursos. Se puede preparar la matriz técnica documentada, pero no implementar un contrato incompatible mientras esté pendiente esa decisión. Las pruebas 455/484 pertenecen a TASK-011, no validan una implementación inexistente de TASK-007.

### Decisión y plan TASK-007 — READY → IN_PROGRESS

El usuario elige auditoría obligatoria, actualización coordinada/gradual y activación posterior a verificar producción compatible. Sin despliegues, merge ni migración autorizados. Contrato v1: cada operación cliente de creación/edición guarda en transacción documento financiero + evento nuevo e inmutable con imágenes exactas + enlace en `auditoriaFinanciera/{coleccion}/documentos/{id}`. Las reglas definitivas verifican enlace y evento inexistente antes/nuevo en getAfter, UID/colección/ID, request.time e imágenes. La eliminación cliente queda cerrada; papelera/restauración son transacciones Admin auditadas. Sin campos adicionales en documentos financieros ni eventos retrospectivos. Añadir auditoría a categorías y reparación legacy de cuenta; conservar creación y todos los estados TASK-011. Acotar operaciones agrupadas a límites de lecturas y probar límites con emulador.

Archivos: helpers/tipos de history, hooks de categorías/ahorro, APIs cuenta/papelera, reglas finales y transición derivada, pruebas adversariales por fase y documentación operativa. Revisar pestañas viejas, errores permission-denied, service worker y cachés; nunca reintentar con escritura no auditada. Validar contrato y esquema completos, concurrencia/reintentos, servidor/legacy/papelera/recalibración y rollback. La activación productiva será una tarea de publicación dependiente de integración a main y despliegue de aplicación autorizados/verificados, separada del estado de implementación y sin bloquear por sí sola TASK-008 tras publicación Git de TASK-007.

### Actualización de política — decisión del usuario TASK-007

La decisión pendiente descrita en la investigación anterior quedó resuelta: auditoría final obligatoria con actualización coordinada/gradual. El contrato v1 y los límites no equivalen a activación productiva. La fase externa se registra en TASK-PUB-007; por instrucción explícita no bloquea innecesariamente el desarrollo posterior una vez publicada la implementación. Se mantienen aprobaciones separadas y no se permitirá una excepción productiva indefinida. No se hizo commit, merge, push ni despliegue durante esta implementación.

### Validación TASK-007 — 2026-12-08

Suite completa ejecutada: 459 unitarias/36 archivos (baseline455/35), 513 Firestore/20 archivos (baseline484/19). Se conservan las aserciones y 484 casos anteriores; sus pruebas de esquema/legacy cargan explícitamente el artefacto de transición. El caso existente que omite historial de un toque solo-timestamp sigue pasando porque ahora se omite también la escritura financiera, no porque se permita escribir sin auditar. La suite definitiva nueva verifica once documentos/colecciones de escritura cliente, ausencia/falsificación/replay/duplicados/propiedad/creación inmutable, cadenas concurrentes, legacy, presupuestos de accesos y las cuatro combinaciones de estados TASK-011. Seis casos adicionales verifican reparación real auditada e inyección de fallo del evento Admin para creado/editado/eliminado/recuperado/recalibrado, con fuente/enlace/historial sin cambios parciales. Unitarias prueban además reintento de grupo cuyo segundo documento cambió, aviso único sin fallback, versión servida sin caché e identidad de artefactos salvo puerta de activación.

TypeScript completo 0, incluida repetición sin caché secuencial después del build; ESLint y build de producción correctos, `/api/version` incluido. `audit:rules:check` y diff correctos. Los avisos MetadataLookupWarning del emulador no impidieron su salida0. Hubo fallos intermedios de preparación (fixtures incompletas sin actualizadoEn y carga de fase incorrecta en suites con readFileSync multilínea), corregidos antes de esta validación; no se desactivaron pruebas ni se relajaron esquemas para obtener éxito. Ninguna modificación a fórmulas, reglas de dinero, dependencias, datos reales ni configuración TypeScript para ocultar la incidencia `.next` previa. No se ejecutó navegador productivo ni se verificó un despliegue de aplicación v1. TASK-PUB-007 sigue BLOCKED; la protección productiva no se declara activa. TASK-008 no se ha iniciado.

### Publicación Git TASK-007 verificada — 2026-12-08

Autorización explícita del usuario para implementación y registro documental de finalización. Se inspeccionaron status/diff y los 41 archivos pendientes eran exclusivos de TASK-007, sin secretos ni cambios ajenos. Commit `2b4af71bc15d5993ba52638cf85919a0a6b918d1` (`feat: enforce verifiable atomic financial audit contract`) publicado con upstream `origin/feat/financial-audit-guarantees`; push correcto y `git ls-remote --heads origin feat/financial-audit-guarantees` devolvió el hash exacto. Árbol limpio tras implementación, antes de este cierre. Validación previa preservada (459 unitarias, 513 Firestore, TypeScript0, ESLint/build correctos); diff y sincronización de reglas repetidos correctamente antes de publicar.

TASK-PUB-007 permanece BLOCKED/PENDING_APPROVAL, no activada en producción. No se publicó transición ni reglas definitivas; no hubo merge a main ni Vercel. [docs/AUDIT-ROLLOUT.md](docs/AUDIT-ROLLOUT.md) sigue siendo referencia obligatoria, con verificación de clientes, ventana de transición con cierre explícito, aprobaciones por fase y rollback compatible.

Compatibilidad revisada de tareas posteriores: TASK-008 debe presentar datos derivados sin writes ni cambios de cálculo; TASK-009 debe ejecutar ambas fases de reglas, checker de artefactos y escenarios de writes auditados en emulador, sin confundir versión local con producción; TASK-010 debe actualizar el mismo movimiento mediante helpers v1, preservando creación, independencia tarjeta/banco y sin borrar/recrear. Cualquier futura escritura financiera debe conservar fuente/evento/enlace atómicos; ninguna tarea puede reintroducir SDK writes directos ni publicar reglas por aprobar Git. Estos requisitos se revisarán en sus ramas dedicadas antes de implementar. El seguimiento de cierre se publica bajo esta misma autorización, sin cadena de commits autorreferenciales.

### Plan TASK-008 — READY → IN_PROGRESS

Evidencia: aggregate.ts suma todos los resúmenes existentes pero no sus tres importes pendientes/proyectados; CreditCardsView no consume esos campos y su resumen llamaba ambiguamente “Monto pendiente conocido” al saldo oficial. Añadir tres totales derivados al agregador; pasarlos por BudgetContent; mostrar una fila de estimaciones por tarjeta y agregado, con notas que los separen de reservas/disponible. Añadir errorDatos para evitar presentar números parciales tras fallo de carga. La fuente de verdad de cálculo sigue en summary.ts; no se edita. Ningún nuevo helper de escritura es necesario: compatibilidad de auditoría v1 por ausencia de mutaciones; AUDIT-ROLLOUT.md y TASK-PUB-007 siguen vigentes.

### Validación TASK-008 — 2026-12-08

`npm test`: 473 pruebas/37 archivos (+14 respecto 459/36); `npm run test:rules`: 513/20, todas las regresiones de transición y contrato definitivo de TASK-007 conservadas. `npm run lint`, `npm run build`, typecheck completo sin caché tras build, `npm run audit:rules:check` y `git diff --check` correctos. Seis casos nuevos de agregado y ocho de UI (17 pruebas focalizadas incluidas las3 anteriores del agregador), con carga/error, ceros, legacy, varios estados, crédito, inactivas y redondeo. No se eliminaron ni debilitaron tests anteriores; expectativa de objeto vacío conserva valores previos y añade tres0.

Typecheck inicial falló por recurrencia local de tres copias idénticas `.next/types/* 2.ts` (TS6200/TS2300/TS2428). Comparación byte a byte y hashes/mtime/ctime conservados en `/private/tmp/task008-next-duplicates-emhqzxtk/manifest.json`; se trasladaron únicamente las copias verificadas a ese respaldo, fuera del repositorio, antes de regenerar build. Repetición completa0 sin cambios de tsconfig, exclusiones o modo estricto. No se considera investigada/resuelta su causa. En la comprobación completa posterior se corrigió también un flag de expresión regular de un test nuevo incompatible con el target ES2017, sin cambiar el target ni la intención del test; la repetición completa pasó con0. No hay errores de código fuente pendientes.

Cambios de producción limitados a agregación derivada y presentación/conexión de lectura. No se modifica persistencia, reglas, helpers de auditoría, fórmulas de banco/ventanas ni estados TASK-011. No hay publicación Firebase requerida por TASK-008; TASK-PUB-007 sigue BLOCKED/PENDING_APPROVAL y AUDIT-ROLLOUT.md es obligatorio antes de cualquier activación. No se hizo commit/push de TASK-008 ni deploy/main. Pruebas de UI son renderizado estático; no se verificó navegador ni producción. Próxima candidata de desarrollo: TASK-009 tras autorización y verificación Git de TASK-008.

### Reanudación verificada — 2026-12-09

El usuario reanuda explícitamente el modo continuo tras su pausa y pide registrar TASK-012 sin interrumpir trabajo previo. Inspección inicial: `feat/pending-projected-card-amounts`, HEAD `66f767f42486851f9eccba65d9427a12300c40b2`, ocho archivos modificados y un test nuevo, todos correspondientes a TASK-008; ningún commit local posterior. Consulta remota `git ls-remote --heads origin main feat/financial-audit-guarantees feat/independent-card-bank-states feat/pending-projected-card-amounts`: auditoría `66f767f`, TASK-011 `123478d`, main `6dab6c7`, rama TASK-008 ausente. Última COMPLETED comprobada: TASK-007; última VALIDATED local: TASK-008, no una tarea reconstruida o abandonada.

Rama documental dedicada `docs/register-task012-resume` creada antes de editar desde el mismo HEAD, preservando todos los cambios previos de TASK-008 (origen/propiedad registrados; copia de entrada en `/private/var/folders/c2/jb9t4wf94ynf2_w2x35pjzfw0000gn/T/control-gastos-resume-t8gma4uq`). La solicitud permite este registro documental acotado sobre trabajo VALIDATED preservado, no implementar TASK-009/012 sobre dependencias sin publicar. Separar los commits del registro y TASK-008 al recibir autorización; no incluir cambios independientes en un cierre. TASK-PUB-007 sigue BLOCKED/PENDING_APPROVAL; no se consultaron de nuevo reglas o clientes productivos ni se desplegó nada. La evidencia Firebase del 2026-12-08 sigue siendo la última registrada, no una certificación actual nueva.

Revalidación completa del parche TASK-008 el 2026-12-09: `npm test -- src/lib/budget/__tests__/credit-card-aggregate.test.ts src/components/budget/CreditCardsView.test.tsx` 17/2; `npm test` 473/37; `npm run test:rules` 513/20, transición y definitivo conservados; `npm run lint` salida0; `npm run build` salida0; `npm run typecheck -- --incremental false` después del build, salida0 sin diagnósticos; `npm run audit:rules:check` y `git diff --check` correctos. El primer emulador falló por puertos restringidos del sandbox; repetición fuera del sandbox correcta. El primer build falló descargando Geist/Geist Mono de Google Fonts; repetición con red correcta, sin cambiar fuentes/configuración. No hubo nueva recurrencia de duplicados `.next` en esta validación; su causa histórica sigue pendiente. No se verificaron navegador completo, FCM real ni producción.

Registro TASK-012/reanudación validado documentalmente: 14 IDs/registros únicos, estados válidos y acordes con índice, dependencias existentes/acíclicas y enlaces locales válidos; revisión de requisitos, impactos en TASK-008/009/010/011/PUB-007, invariantes y decisiones previas a implementar. README y los cinco archivos de aplicación/pruebas heredados de TASK-008 comparados byte a byte con copia de entrada: idénticos. Solo se editaron TASKS/ROADMAP/CHANGELOG en esta reanudación. TASK-012 permanece PLANNED; TASK-008 VALIDATED esperando aprobación Git. La nueva documentación no requiere Firebase. No hay commits/push/merge/despliegues nuevos; no iniciar TASK-009 antes de resolver publicación y cierre.

### Publicación Git TASK-008 — 2026-12-09

Commit `7a31be615a235a8917a872358b62dcc9e9f13681` (`feat: display pending and projected card amounts`), nueve archivos exclusivos de TASK-008. Push a `origin/feat/pending-projected-card-amounts` correcto y `git ls-remote --heads origin feat/pending-projected-card-amounts` coincide exactamente. Registro TASK-012 separado antes del staging, con copia íntegra preservada; no se incluyó en este commit ni en este cierre. Autorización explícita del usuario incluye publicación de implementación y cierre.

Revalidación previa completa el 2026-12-09: 17 pruebas focalizadas, 473 unitarias/37 archivos, 513 Firestore/20 archivos, TypeScript sin caché0 después del build, ESLint/build/artefactos/diff correctos. Sin modificación de código desde esa validación. Firebase NOT_REQUIRED para TASK-008; TASK-PUB-007 sigue BLOCKED/PENDING_APPROVAL. No hay merge a main, Vercel, cambios a datos productivos ni reglas publicadas. Este seguimiento limitado se publica bajo la misma aprobación, sin autorreferencia.

### Autorización de publicación documental — 2026-12-09

El usuario autoriza commit/push de TASK-008 y del registro TASK-012/reanudación en commits separados, incluidos sus respectivos cierres. TASK-008 y cierre publicados/verificados antes de restaurar exclusivamente el registro documental. Rama documental avanzada por fast-forward; ningún cambio se perdió ni se mezcló con la implementación. El registro no significa completar la función TASK-012: permanece PLANNED. Tras verificar su publicación/cierre, continuar con TASK-009 en rama nueva. Se mantienen TASK-PUB-007 pendiente y las decisiones financieras de TASK-012 antes de implementarla.

### Publicación del registro TASK-012/reanudación — 2026-12-09

Commit documental `3ee206ec69c84acd949dede08731bb37e923a884` (`docs: register TASK-012 and resume verified development`), exclusivamente TASKS/ROADMAP/CHANGELOG. `git push --set-upstream origin docs/register-task012-resume` correcto; `git ls-remote --heads origin docs/register-task012-resume` confirmó exactamente el hash. TASK-008 y su cierre ya estaban publicados y verificados; ningún archivo de aplicación incluido en este registro. Validación documental: 14 IDs/registros únicos, dependencias existentes/acíclicas, estados/índice/enlaces correctos y diff limpio.

Registro completado en Git; la función TASK-012 permanece PLANNED, sin confundir la publicación de requisitos con su implementación. Este cierre limitado está incluido en la autorización y no registra su propio hash futuro. Firebase NOT_REQUIRED; TASK-PUB-007 conserva BLOCKED/PENDING_APPROVAL, sin main/Vercel/Firebase. Al verificar este push y árbol limpio, iniciar TASK-009 automáticamente. Las decisiones materiales de TASK-012 se presentarán antes de cualquier comportamiento no definido.

### TASK-009 — validación local completa, 2026-12-09

Base publicada `2881294b201d148d7a5c54b8332f09a07b1c99fa`, árbol limpio antes de crear `test/ci-and-financial-e2e`. Implementación acotada a CI/E2E, conexión protegida de SDKs a emuladores y documentación. Diff de lockfile: solo @playwright/test1.65.2, playwright1.65.2 y playwright-core1.65.2 añadidos; ninguna dependencia previa cambió de versión. Configuración y reglas Firebase de producción, AUDIT-ROLLOUT y cálculos financieros sin cambios. Todas las fixtures son sintéticas y los Admin writes de preparación se describen como tales, sin inventar auditoría previa.

Entorno local Node24.11.0/JavaTemurin21.0.12.1/macOS; CI declara Node22/Java21/Ubuntu y requiere su primera ejecución alojada tras subir el workflow. Comandos y resultados: guardas9, unitarias482/38, Firestore513/20, E2E4/4 Chromium21.2s, lint0, build0, typecheck completo sin caché0 después del build, artefactos sincronizados y diff0. No se redujeron pruebas anteriores, no hay tests omitidos ni configuraciones de compilación relajadas. E2E usa reglas definitivas; la suite de reglas conserva ambas fases. Los avisos MetadataLookupWarning/NO_COLOR no impidieron salida0. El build necesitó red para fuentes; emuladores/navegador se ejecutaron fuera del sandbox por sus puertos/procesos locales. No se presentó nueva incidencia de duplicados .next; su causa histórica sigue sin resolver.

Los ajustes de preparación corrigieron selector de solicitud enviada, carga de popup emulado, CDN de presentación opcional, contenedor del disponible, snapshot posterior a edición para restauración exacta y espera semántica del cierre async de formulario antes de abrir el siguiente. No se cambió el comportamiento de la aplicación para adaptar estos casos. El experimento añadido de varias pestañas se registró con reproducción/hipótesis y trazas en ROADMAP y `/private/tmp/task009-multitab-investigation`; queda fuera de la aceptación inicial de cuatro recorridos y no se afirma validado. No se eliminó ninguna prueba del baseline ni se ocultó el hallazgo como éxito.

Git pendiente de nueva aprobación para TASK-009 y su cierre; usuario solo autorizó TASK-008 y registro TASK-012 con sus cierres, ya publicados/verificados. Firebase NOT_REQUIRED para TASK-009: no hay cambios de reglas/índices/configuración productiva. TASK-PUB-007 permanece BLOCKED/PENDING_APPROVAL sin ventana abierta ni autorización main/Vercel/Firebase. TASK-010 no iniciada; TASK-012 PLANNED y sus decisiones se presentarán antes de implementar comportamiento no definido.

### Publicación Git TASK-009 — 2026-12-09

Autorización explícita del usuario para implementación y cierre. Commit `b8fb7f9666c4fffaab1731aa162b2e3d17610c86` (`test: add CI and audited financial browser flows`), 18 archivos exclusivos; `git push --set-upstream origin test/ci-and-financial-e2e` correcto y `git ls-remote --heads origin test/ci-and-financial-e2e` confirmó el hash exacto. Validaciones locales anteriores reutilizadas: código/configuración/dependencias y entorno relevante sin cambios; diff/staging comprobados, sin repetir suites costosas.

TASK-009 COMPLETED en Git; esto no acredita GitHub Actions alojada. Su consulta puntual se registrará por separado, sin polling repetido ni afirmar éxito no observado. Cierre limitado a la misma tarea, incluido en la autorización, sin autorreferencia. Firebase NOT_REQUIRED; TASK-PUB-007 conserva activación pendiente y AUDIT-ROLLOUT intacto. El usuario ordena publicar después solo la documentación autorizada y pausar antes de TASK-010.
