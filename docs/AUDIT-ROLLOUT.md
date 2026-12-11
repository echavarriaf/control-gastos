# TASK-007 — publicación coordinada de auditoría obligatoria

Estado productivo y dependencias: [TASKS.md](../TASKS.md). Este procedimiento no autoriza Git, integración a main, Vercel ni Firebase. La implementación validada no significa que la protección esté activa. La publicación se registra en TASK-PUB-007 para que la integración pendiente no bloquee el desarrollo de TASK-008.

El [plan del candidato definitivo](PRODUCTION-RELEASE-PLAN.md) fija la evidencia, las aprobaciones, la ventana propuesta y las verificaciones/rollback por fase.

## Contrato y alcance

Cada creación/edición financiera cliente guarda atómicamente: documento financiero, evento v1 nuevo en `users/{uid}/historialCambios/{eventoId}` y enlace `{version: 1, eventoId}` en `users/{uid}/auditoriaFinanciera/{coleccion}/documentos/{id}`. No se modifica el esquema de los documentos financieros. El evento contiene las imágenes completas originales/finales; el enlace debe apuntar a un evento que no existía antes del commit, creado por ese UID y para ese documento. El evento debe apuntar a su vez al mismo enlace. No se admiten eventos falsos, duplicados, reutilizados o de otra cuenta. Los eventos existentes siguen siendo legibles e inmutables para el cliente.

Las reglas definitivas (`firestore.rules`) exigen el contrato en gastos, pagos de tarjeta/fijos, tarjetas, compromisos, configuraciones, ingresos, movimientos de cuenta, ahorro y categorías. Los clientes no pueden borrar registros financieros bajo esas reglas. Eliminación/restauración se realizan en la API de papelera, con transacción Admin, su archivo, evento y enlace. La cuenta bancaria sigue siendo de escritura exclusiva del servidor, incluyendo recalibración y reparación de listas legacy.

Los helpers preservan `creadoEn` cuando existe; no inventan una fecha histórica cuando falta. Las ediciones legacy adoptan el enlace al guardar un cambio real, sin migrar masivamente ni rellenar eventos pasados. Los cambios que solo actualizan `actualizadoEn` se omiten **antes de escribir**: no producen una mutación financiera sin evento. Las transacciones personalizadas que sí escriben deben registrar evento y enlace. Los estados independientes de tarjeta y banco se conservan en las imágenes completas, sin acoplarlos.

Admin no está sujeto a reglas. Las operaciones privilegiadas de la aplicación usan `escribirCambioFinancieroServidor` para escribir mutación/evento/enlace juntos. Credenciales administrativas, consola, scripts externos, IAM y almacenamiento WORM están fuera de la garantía de reglas; no se afirma protección frente a un operador privilegiado.

## Artefactos y límites

- `firestore.rules`: definitivo, `auditoriaObligatoria() == true`.
- `firestore.transition.rules`: transición, mismo contenido salvo el literal `false`. Permite temporalmente el protocolo anterior y habilita el nuevo. **No ofrece auditoría obligatoria universal**.
- `firebase.transition.json`: selecciona solo las reglas transitorias.
- `npm run audit:rules:check`: falla si ambos archivos difieren en algo más que ese literal.
- Las suites de esquema/legacy verifican la fase transitoria con sus aserciones anteriores. `audit-contract-rules.test.ts` verifica las reglas definitivas por colección y ataques. Ambas se ejecutan en `npm run test:rules`; no se excluye ni desactiva ninguna prueba anterior.
- Las reglas hacen lecturas puntuales de autorización, documento anterior/final, evento nuevo y enlace; se cachean referencias compartidas por commit. El emulador prueba tres categorías por transacción y dos compras con distintas tarjetas/categorías. Los helpers limitan los grupos a tres categorías o dos registros con referencias externas (como máximo nueve escrituras físicas por grupo). No se promete que lotes arbitrarios cumplan los límites de 10 accesos por escritura y 20 por operación atómica.
- Un intercambio de categorías de orden distinto modifica solo sus dos filas atómicamente. Si hay órdenes legacy repetidos, la renumeración se limita a tres filas realmente cambiadas; si excede el presupuesto se rechaza **sin escrituras parciales**. No se divide un reordenamiento en commits parcialmente aplicados.

## Fases y puertas de publicación

1. **Implementación y Git.** Completar typecheck, unitarias, emulador de ambas fases, ESLint, build, revisión de diff y sincronización de artefactos. Obtener aprobación Git; publicar y verificar SHA remoto. Registrar implementación validada/publicada con activación productiva pendiente.
2. **Preparar destino y transición.** Obtener autorización explícita para integrar a main cuando corresponda; no hacer merge automático. Verificar configuración y proyecto `control-gastos-f89e4`, descargar reglas desplegadas en modo lectura, guardar ruleset/SHA y comparar *todos* los cambios pendientes. Solicitar autorización independiente para reglas transitorias. Tras aprobación: `npm run deploy:rules:transition -- --project control-gastos-f89e4`. Leer el release y verificar bytes/SHA contra `firestore.transition.rules`. Este paso habilita el nuevo enlace sin activar aún la exigencia. Es necesario antes de que el cliente v1 empiece a escribir enlaces/eventos v1; las reglas anteriores los rechazan.
3. **Actualizar aplicación.** Con integración y despliegue Vercel explícitamente autorizados, publicar el mismo commit aprobado. Verificar el commit real servido por `/api/version` (`auditContract: 1`, `commit` esperado, respuesta `Cache-Control: no-store`) y el marcador HTML `financial-audit-contract=1`. Estos marcadores acreditan versión, **no por sí solos la integridad de todos los flujos**. Completar la matriz funcional aprobada en un entorno/cuenta de prueba autorizado y verificar en el navegador la carga del cliente compatible. No crear movimientos sintéticos en cuentas financieras reales sin autorización. Registrar URL, SHA, fecha, verificación y responsables.
4. **Sesiones, pestañas y cachés.** Solicitar recarga completa de pestañas abiertas. Comprobar una pestaña nueva, una anterior recargada, navegación desde una notificación y la versión servida tras actualización. El service worker existente es de mensajería: no tiene manejador `fetch` ni caché de HTML/JS; `skipWaiting/clients.claim` no sustituye el JavaScript de una pestaña ya abierta. No borrar IndexedDB, datos financieros o tokens como supuesto mecanismo de actualización. No hay escritura offline persistente configurada en Firebase; los helpers usan transacciones y nunca degradan a escrituras no auditadas. Una pestaña anterior puede seguir usando el contrato antiguo durante la transición, pero debe actualizarse antes de activar las reglas finales.
5. **Activar exigencia.** Solo después de verificar la producción compatible y obtener nueva autorización específica para reglas definitivas: `npm run deploy:rules -- --project control-gastos-f89e4`. No publicar otros recursos. Releer release, comprobar igualdad y SHA con `firestore.rules`. Verificar con un cliente/cuenta de prueba autorizado que una operación v1 pasa y una sin auditoría falla. Si no se dispone de evidencia verificable de esa prueba, registrar activación pendiente, no afirmar garantía efectiva. Registrar ruleset, timestamp, commit de aplicación/reglas, resultados y activación efectiva.

La transición tiene como salida obligatoria la fase 5 de TASK-PUB-007. Antes de autorizarla se debe asignar responsable y fecha límite explícitos; no activar una excepción temporal sin ventana de cierre acordada. Si la ventana vence sin poder activar, pausar las escrituras financieras/rollout y resolverlo con el usuario; no prolongar la excepción tácitamente ni eliminar esta tarea del registro.

## Sesiones incompatibles y fallos

Al activar la versión definitiva, una pestaña o versión cacheada que todavía no envía el contrato recibe `permission-denied`; no se aplican sus modificaciones financieras. El cliente nuevo muestra aviso y botón de recarga voluntaria ante un rechazo que no corresponde a una imagen obsoleta comprobada. Nunca recarga automáticamente un formulario ni asume que todo fallo de autorización se debe a caché. Los reintentos solo se permiten si se verifica que algún documento leído cambió, con límite; un rechazo sin cambio no se reintenta ni se convierte en un write directo. El cliente antiguo no contiene ese aviso: comunicar la recarga es parte del procedimiento, no una garantía del JavaScript que ya tiene abierto.

## Rollback seguro

- Antes de activar reglas definitivas: detener el rollout, conservar datos/eventos/enlaces, y mantener el cliente compatible mientras se corrige. Volver a un cliente anterior requiere evaluar primero que no interpreta estados financieros nuevos incorrectamente; ningún rollback de código migra ni borra datos.
- Después de activar: preferir corrección hacia delante o rollback a un commit **que mantenga el contrato v1**, dejando las reglas definitivas. Puede suspenderse temporalmente la edición para corregir un fallo; lecturas legacy siguen permitidas.
- No volver silenciosamente a reglas transitorias o a un cliente sin contrato. Una emergencia que requiera reabrir escrituras no auditadas necesita autorización explícita independiente, comparación de reglas, alcance/ventana/responsable y nuevo cierre verificado de la excepción. Se perdería la garantía universal durante esa ventana y debe constar en TASKS. Nunca borrar historial ni enlaces para “arreglar” un rechazo.
- Las reglas nunca protegen contra writes administrativos directos. Conservar credenciales e IAM bajo el control operativo habitual; ningún paso de este procedimiento exige mostrar secretos.

## Inventario de escrituras revisadas

| Mecanismo | Colecciones / operación | Cobertura |
| --- | --- | --- |
| `useBudgetData` | Gastos, pagos de tarjeta/fijos y presupuesto | Helpers auditados v1 |
| `useCreditCards`, `useFixedCommitments` | Tarjetas/compromisos | Helpers v1, creación original preservada |
| `useIncomeData`, `useIncomeTransactions` | Configuración de ingreso e ingresos | Helpers v1, formatos de fecha existentes |
| `useSavingsGoals` | Metas y asignaciones transaccionales | Evento/enlace en la misma transacción, sin movimientos bancarios nuevos |
| `useExpenseAccount` | Movimientos manuales | Helpers v1 |
| `useCardCategories` | Inicialización, edición y orden | Helpers v1/grupos acotados; inicialización concurrente no sobrescribe documentos existentes |
| API cuenta GET/PUT | Reparación legacy y recalibración | Helper Admin único con evento/enlace atómicos |
| API papelera | Archivar/restaurar | Documento, archivo, evento y enlace en la misma transacción; copia exacta y límites de recalibración |
| Auth/access requests/Admin users/push | Autorización, dispositivos y estados de entrega | No mutan documentos financieros; mantienen seguridad propia, sin añadirlos artificialmente al historial financiero |
| Exportación | Lecturas | Sin mutación financiera |
