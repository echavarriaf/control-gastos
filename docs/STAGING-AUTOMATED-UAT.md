# TASK-018 · Aceptación automatizada

La suite trabaja localmente contra [el dominio canónico](https://presupuesto-staging.vercel.app) y Firebase `presupuesto-staging`. El navegador verifica HTTPS, la respuesta de `/api/version`, la franja Staging, el destino Firestore y una API protegida que valida la sesión. El acceso a Identity Toolkit y Secure Token se limita a la clave web asociada al proyecto. Las reglas de acceso de la aplicación permanecen vigentes. No se requiere facturación ni CI alojada.

## Inicio y ejecución

1. En Terminal, configura `UAT_FIREBASE_WEB_API_KEY_SHA256` con la huella ya verificada en `STAGING_FIREBASE_WEB_API_KEY_SHA256` del cliente web de Firebase **staging**. Es la huella de configuración web pública, no la clave privada de Firebase Admin. Usa el valor localmente.
2. Ejecuta `UAT_MODE=login npm run test:uat`. En la ventana de Chromium, inicia sesión manualmente con la cuenta de prueba **ya autorizada**. La herramienta no introduce credenciales, no guarda cookies de Google y bloquea las escrituras de Firestore del navegador. Si Google rechaza el navegador o si la sesión no puede persistirse, registra el caso como pendiente y conserva la aceptación manual en Safari. El estado se guarda en `.uat-local/storage.json` con permisos 0600. Retira ese archivo privado antes de guardar otra cuenta o si caduca/revocas la sesión.
3. Para la identidad dedicada, ejecuta `UAT_AUTOMATION_PASSWORD=1 UAT_READ_UID=<uid-dedicado> npm run test:uat -- --project=Chromium`. UAT-15 también usa `UAT_ISOLATION_OWNER_UID` y `UAT_EXISTING_DOCS_FILE` para localizar una ruta conocida de solo lectura. La variante sin esas opciones reutiliza una sesión local ya verificada. Firefox, WebKit de escritorio y WebKit móvil simulado están disponibles mediante `--project`. WebKit de Playwright es evidencia separada de Safari real. El modo de lectura bloquea las escrituras financieras, incluido el GET bancario que puede completar un snapshot legacy. UAT-01 es anónimo y no requiere la huella ni el estado guardado.
4. **Solo con autorización explícita para nuevas escrituras en staging**, ejecuta `UAT_MODE=write UAT_WRITE_UID=<uid-autorizado> UAT_RUN_ID=<id-unico> npm run test:uat -- --grep '<casos-autorizados>'`. Todos los registros sintéticos incluyen el ID de la corrida o una referencia a una fixture que lo contiene. Para una cuenta compartida con pruebas manuales, usa `UAT_EXISTING_DOCS_FILE` con el inventario de rutas de documentos y sus versiones verificado por el operador. Bloquea las mutaciones sobre esas rutas, configuraciones compartidas y la recalibración. El escenario UAT-07 requiere una cuenta nueva, vacía y comprobada por el operador; únicamente para esa cuenta puede indicarse también `UAT_CLEAN_UID`. Una cuenta con un snapshot legacy incompleto queda bloqueada. Evita operar la misma cuenta simultáneamente durante las comparaciones de saldo.
5. Usa `npm run test:uat:emulator` para la validación sintética local de los flujos de escritura. El comando utiliza el proyecto demo y los emuladores Auth/Firestore fijados a loopback. Se puede usar `npm run test:e2e` para reutilizar los escenarios de sesiones, cambio de cuenta, calendario, arrastres, deduplicación, pagos y cuotas del proyecto demo.
6. Para las pruebas dirigidas de UAT-13/UAT-14, `UAT_MODE=transition UAT_CONFIRM_WRITES=presupuesto-staging UAT_WRITE_UID=<uid-dedicado> UAT_RUN_ID=<id-unico> npm run test:uat` usa el SDK oficial de Firebase con el archivo local protegido. Requiere autorización de escritura, inventario previo y huella verificada. El modo se limita al UID dedicado y rechaza reutilizar la configuración de presupuesto o una fixture existente. Para revalidar un período ya sembrado, usa la comprobación de solo lectura del cierre.

Los informes de lectura, escritura y emulador se guardan por separado en `.uat-local/acceptance-<modo>.md`, ignorado por Git. En staging, las capturas de fallos enmascaran contenido y las trazas contienen solo categorías, duración y pasos verificados, sin red, almacenamiento ni datos de formulario. Las trazas completas solo se conservan en emulador con datos sintéticos. Si `/api/version` no publica SHA, el informe lo indica. Para vincular una corrida a un deployment concreto, corrobora el SHA con los metadatos del deployment en Vercel.

## Validación inicial

Chromium 159.0.8154.6. La ejecución remota de solo lectura usó el deployment documentado de `490f50e`, corroborado en Vercel, con contrato v1. Las pruebas emuladas usaron el código local con los emuladores demo.

| ID | Entorno | Resultado | Observación |
| --- | --- | --- | --- |
| UAT-01 | Staging | PASS | Aplicación accesible, APIs protegidas y Firestore rechazaron el acceso anónimo. |
| UAT-07 | Emulador | PASS | Cuenta nueva sin saldo inicial, calibración a $1,000 y recalibración a $1,100 con auditoría. |
| UAT-08 | Emulador | PASS | La compra pendiente conserva $100 de saldo oficial y proyecta $175; contabilizarla deja un solo movimiento y $175 oficiales. |
| UAT-09 | Emulador | PASS | El pago propio reduce el banco en $40 solo al liquidar el retiro. El pago externo reduce la deuda y conserva el banco. |
| UAT-10 | Emulador | PASS | Ingreso de $30 y gasto de $10 incrementan el banco en $20 netos con auditoría. |
| UAT-11 | Emulador | PASS | Reserva de $35 a cinco días, coste estimado separado, cargos reales de $3 de interés y $2 de comisión, anticipo y liquidación sin duplicar deuda. |
| UAT-12 | Emulador | PASS | Ahorro de $25 y cargo de fijo parcial de $50 sin salida bancaria. El solapamiento exacto se cubre con los casos financieros de calendario controlado. |
| UAT-02–UAT-06, UAT-07–UAT-12, BUG-UAT-001 | Staging | NOT_TESTED | Pendientes de ejecución automatizada con la sesión Google guardada. Las escrituras UAT-07–UAT-12 requieren autorización. |
| UAT-13–UAT-15 | Staging | BLOCKED | Historia cerrada con evidencia legítima, cliente legacy y otras cuentas de prueba, respectivamente. |

## Corrida remota uat-491a285c-9444-40df

Chromium 159.0.8154.6, deployment documentado `490f50e`, auditoría v1. La espera del panel autenticado agotó 270 segundos y no se guardó un estado de sesión. Se detuvo la ejecución a la espera de ese estado. La comparación posterior confirmó los 23 documentos preexistentes intactos y cero documentos nuevos. Firebase siguió en Spark sin facturación.

| Estado | Casos | Resultado obtenido |
| --- | --- | --- |
| PASS | Preflight y UAT-01 (evidencia previa) | Proyecto Firebase y franja del entorno correctos, API v1, acceso anónimo protegido y snapshot bancario completo. |
| FAIL | Inicio interactivo | El filtro inicial bloqueó el asistente de Firebase. Con el filtro corregido, Google rechazó el navegador automatizado. Ambos hallazgos constan en BUG-UAT-002. |
| BLOCKED | UAT-08, UAT-09, UAT-10, UAT-11, UAT-12 | La cuenta original no llegó a una sesión automatizada. La cuenta Email/Password ya está verificada y espera autorización específica para escrituras. |
| BLOCKED | UAT-13, UAT-14, UAT-15 | Aceptación real requiere historia cerrada verificable, cliente anterior u otras cuentas de prueba, respectivamente. |
| NOT_TESTED | UAT-02 a UAT-07 y BUG-UAT-001 | Fuera de esta corrida. Se conserva la evidencia manual y emulada previa. |

El alcance autorizado de esta corrida corresponde a la cuenta de prueba original. Migrar los cinco casos a un UID dedicado requiere autorización para esa identidad. BUG-UAT-001 conserva P2.

### BUG-UAT-002 — Inicio Google en Playwright

- **P1 · Cerrado técnicamente y documentado.** El fallo inicial se reprodujo antes de que Google pidiera credenciales tanto en Chromium de Playwright 159.0.8154.6 como en Chrome instalado 158.0.8127.108 con un perfil temporal.
- **Causa:** la lista de destinos de Playwright admite Identity Toolkit v1, pero el asistente servido por Firebase usa también dos rutas v3 en `www.googleapis.com`. Al bloquear `GET /identitytoolkit/v3/relyingparty/getProjectConfig`, el popup muestra `The requested action is invalid`. Con esa lectura habilitada, la siguiente petición `POST /identitytoolkit/v3/relyingparty/createAuthUri` queda bloqueada y aparece `auth/network-request-failed` en consola. Las dos solicitudes devolvieron HTTP 200 al admitirlas únicamente para el diagnóstico con la huella de la clave web de staging. Ambos navegadores intentaron entonces abrir Google; el diagnóstico se detuvo antes del inicio de sesión.
- **Proxy, parámetros y persistencia:** el handler y el iframe respondieron HTTP 200 sin redirección del proxy. El documento del handler coincidió byte a byte con el de Firebase Hosting para el mismo query. El popup envió parámetros únicos, JSON válido y la clave web de staging. La URL de inicio en Google incluyó una sola URI de retorno y apuntó al handler canónico de staging. El contexto partió sin sesión en ambos navegadores. Firebase usa persistencia local con alternativas IndexedDB y de sesión; la falla precede la devolución de Google y la persistencia, que queda pendiente de verificar.
- **Corrección aplicada:** el filtro permite solo ambos métodos y rutas en el modo login de la suite, exigiendo la huella verificada de staging. Pasaron las ocho pruebas focalizadas, TypeScript y ESLint. El diagnóstico con el filtro corregido confirmó HTTP 200 y la navegación al proveedor.
- **Bloqueo adicional:** en el intento interactivo posterior, el usuario reportó que Google mostró `Couldn't sign you in. This browser or app may not be secure.` El ejecutor de Playwright se detuvo sin una sesión guardada. Se conserva la evidencia independiente de OAuth manual en Safari en Mac y iPhone y se adoptó la identidad dedicada Email/Password para automatización. El rechazo de Google al navegador automatizado queda documentado como límite de ese flujo.

### Identidad de automatización Email/Password en staging

El cliente comprueba `allowedUsers/{uid}.activo` y las reglas limitan cada colección a su propietario. La API de cuotas también comprueba el token y la autorización de la cuenta. Es viable reutilizar el cliente desplegado con una sesión iniciada mediante el SDK oficial y sin agregar una pantalla de login a la aplicación. La identidad dedicada autenticó mediante el SDK oficial y completó la suite financiera real, como consta abajo. [SDK web de Firebase Auth](https://firebase.google.com/docs/reference/js/auth) · [Inicio en la web](https://firebase.google.com/docs/auth/web/start).

1. Con autorización, habilitar únicamente Email/Password en Firebase Authentication de `presupuesto-staging`. Mantener Google habilitado para las pruebas manuales y conservar Spark sin facturación. El proveedor se habilita para el proyecto. El filtro de Playwright no ofrece registro y crear una cuenta en Firebase no concede acceso al presupuesto. [Precios de Firebase](https://firebase.google.com/pricing) · [Cuotas de Authentication](https://firebase.google.com/docs/auth/limits).
2. Crear una sola identidad de automatización con correo exclusivo y contraseña aleatoria. Guardar la credencial en el Llavero del Mac o un archivo local con permisos `0600` excluido de Git. Probar que Firebase autentica el UID nuevo y que la aplicación aún deniega el acceso. Si el flujo genera una solicitud, aprobar solo ese UID con `allowedUsers.activo = true` y rol `usuario` usando el procedimiento de operador de staging. Limitar esa aprobación a los metadatos del UID nuevo. La identidad que ejecuta Playwright no recibe privilegios de administración.
3. En un contexto aislado de Playwright, servir la página de arranque y el SDK desde una ruta interceptada localmente bajo el origen canónico de staging. La página solo existe dentro de ese contexto: no hay endpoint desplegado. Usar la misma app Firebase predeterminada y `browserLocalPersistence` con `signInWithEmailAndPassword`. Permitir solo el intercambio de contraseña y las llamadas de sesión necesarias, con la huella web verificada. Antes de usar la sesión, comprobar proyecto, emisor, audiencia, UID, proveedor `password`, franja, contrato v1 y autorización en la app. Guardar solo el estado Firebase de ese origen en la carpeta privada ignorada; mantener trazas crudas y credenciales fuera de los informes.
4. Verificar acceso propio a una fixture y denegación de lectura de una ruta conocida del otro UID. No usar las credenciales de Google en el runner. Inventariar los 23 documentos y comparar sus versiones antes y después. Solicitar autorización para configurar la cuenta bancaria inicial y ejecutar UAT-08 a UAT-12 con fixtures nuevas en el UID dedicado. La aprobación anterior se limitó al UID original. Mantener OAuth manual como evidencia independiente y distinguir la sesión Email/Password de la aceptación de Google.

**Resultado verificado.** Email/Password se habilitó únicamente en `presupuesto-staging` y Google permaneció activo allí. Se creó `uat-automation-1866ca171ca98da6f107` y se autorizó solo ese UID como `usuario`. La credencial se conserva en un archivo local con permisos `0600` ignorado por Git.

`UAT_MODE=password npm run test:uat` pasó en Chromium contra staging con la huella verificada y el inventario de aislamiento configurados. El SDK oficial creó la sesión en el contexto aislado y el cliente desplegado reconoció el UID; la API bancaria devolvió `cuenta: null`. Firestore rechazó con 403 una lectura cruzada y una actualización cruzada sobre una ruta inexistente con precondición de existencia. El UID dedicado partió sin colecciones financieras ni tarjetas. Los 23 documentos del UID original conservan sus versiones. La prueba no ejecutó los recorridos financieros.

## Corrida financiera uat-20261210-1866-01

Firebase `presupuesto-staging`, UID dedicado `uat-automation-1866ca171ca98da6f107`, rol `usuario`, Chromium 159.0.8154.6 y auditoría v1. Esta corrida creó los registros sintéticos bajo un identificador común. Los 23 documentos de la cuenta de prueba original conservan sus versiones y esa cuenta recibió cero documentos nuevos. Spark sin facturación. No se eliminaron fixtures.

| Estado | Caso | Resultado verificado |
| --- | --- | --- |
| PASS | UAT-INITIAL | Saldo inicial $1,000 y evento v1 de creación. |
| PASS | UAT-08 | Tarjeta creada y editada. Compra pendiente de $75 con deuda oficial de $100 y proyectada de $175. La contabilización dejó un solo movimiento y deuda oficial de $175. |
| PASS | UAT-09 | Pago propio de $40 redujo la deuda antes de liquidar el retiro. El banco bajó al confirmar el retiro; el pago externo de $20 redujo la deuda sin otro débito. |
| PASS | UAT-10 | Ingreso de $30 y débito de $10 con auditoría v1; efecto neto bancario de $20. |
| PASS | UAT-11 | Financiamiento parcial con reserva de $35 a cinco días. Coste estimado de $8 separado de $3 de interés y $2 de comisión contabilizados. Anticipo y liquidación sin duplicar deuda. |
| PASS | UAT-12 | Ahorro de $25, pago fijo parcial de $50, reserva fija de $145 y solapamiento de $50, sin salida bancaria. Saldo final de $980. |
| FAIL | UAT-08 a UAT-12, primer intento | Se conservaron los fallos de la suite. Los resultados de la segunda ejecución se muestran arriba. |
| BLOCKED | UAT-13 a UAT-15, aceptación integral | Historial cerrado verificable, cliente legacy y supuestos adicionales de sesión real. La denegación cruzada del UID dedicado ya tiene evidencia propia. |
| NOT_TESTED | UAT-02 a UAT-07 y BUG-UAT-001 en esta corrida | Fuera de este alcance. UAT-01 y UAT-AUTH-PASSWORD mantienen su evidencia previa. |

**BUG-UAT-003 · P1 · Corregido y revalidado.** La suite esperaba abrir el formulario de tarjetas y preparar las categorías iniciales de la cuenta dedicada. En el primer intento encontró dos botones para abrir el administrador y su filtro bloqueó las categorías iniciales. Se desambiguó el botón y se permitió únicamente la creación atómica de las tres categorías base si faltan en la cuenta dedicada. El reintento completó las operaciones de tarjeta, cuotas y pagos.

**BUG-UAT-004 · P2 · Corregido y revalidado.** La suite esperaba registrar un débito sin tarjeta y verificar un apartado sin salida bancaria. Primero intentó usar un selector deshabilitado en una cuenta sin tarjetas y comparó el saldo después del apartado contra una lectura previa que no estaba sincronizada con el ingreso ya guardado. El reintento respetó la selección vacía, verificó el saldo contra los documentos de Firestore y reutilizó el ingreso y la meta ya auditados. Pasaron las mismas aserciones financieras.

Los informes y artefactos locales están en `.uat-local/acceptance-write.md` y `.uat-local/uat-20261210-1866-01-attempt1/`. La aprobación para esta corrida se limitó al UID dedicado.

## Evidencia complementaria y límites

| Caso | Cobertura emulada reutilizable o aceptación restante |
| --- | --- |
| Sesiones, aislamiento y borradores | `e2e/auth-multitab.spec.ts` y `e2e/financial-flows.spec.ts`: renovación inducida, segunda cuenta, recarga, borrador y salida. UAT-03 observa una renovación real tras adelantar el reloj del navegador; la renovación natural durante una sesión larga y los casos con otras cuentas reales quedan como aceptación separada. |
| Auditoría, reservas y cuotas | `e2e/confirm-pending.spec.ts`, `e2e/installment-plans.spec.ts`, `e2e/financial-flows.spec.ts` y las pruebas financieras y de reglas existentes. La revisión de solapamiento exacto y reservas depende de la quincena y ventana activas. Las comprobaciones adicionales usan fixtures emuladas con calendario controlado. |
| Historial cerrado | `e2e/carry-over-history.spec.ts` verifica saldos generados y transferidos, estimación, sin cobertura, CSV y restauración. UAT-13 en staging necesita períodos cerrados con historial legítimo. |
| Cliente anterior | `src/lib/firestore/__tests__/firestore-rules.test.ts` comprueba escrituras compatibles con la transición y `audit-contract-rules.test.ts` el contrato definitivo y la adopción al editar. UAT-14 requiere el cliente anterior disponible y permiso para escrituras sintéticas bajo transición. Las reglas definitivas se verifican solo en emulador. |
| Manual | Navegadores y dispositivos físicos, renovación natural, cuenta suspendida, segunda cuenta real, actualización de un cliente antiguo y apertura desde push controlado cuando esté autorizada. Conserva la [evidencia ya reportada](../TASKS.md#task-018) para los pasos efectivamente comprobados. |

BUG-UAT-001 es P2, corregido localmente. El selector nativo tiene 48 px, estilo de campo y foco visible. Se verificaron dimensiones, bordes, tipografía, padding y sincronización en Chromium, Firefox y WebKit con anchos de escritorio y móvil. Los selectores de movimientos, depósitos y período ya tienen altura explícita. Compromisos, filtros de arrastres y cuotas usan estilos propios y quedan en la revisión visual de Safari físico. La lógica financiera conserva las mismas estrategias. La corrección está pendiente de publicación y aceptación en Safari real.

## Matriz consolidada UAT-01 a UAT-15

Staging usó el despliegue `490f50e` corroborado en Vercel y el contrato de auditoría v1. Las corridas de navegador automatizado usaron Chromium 159.0.8154.6, salvo donde se indiquen otros motores. Safari real corresponde a la evidencia manual reportada por el usuario. **BLOCKED** identifica un requisito todavía pendiente, incluso cuando sus verificaciones parciales pasaron. **NOT_TESTED** identifica una comprobación que aún no se ejecutó en el entorno indicado.

| ID | Estado consolidado | Staging real | Emulador y Safari real |
| --- | --- | --- | --- |
| UAT-01 | PASS | Acceso anónimo rechazado en API y Firestore. Push y cron deshabilitados, aislamiento confirmado. | Safari real mostró la pantalla pendiente antes de la aprobación. |
| UAT-02 | PASS | Recarga, multipestaña y borrador con Email/Password. | Emulador PASS. Persistencia y borrador con Google OAuth reportados en Safari real. |
| UAT-03 | PASS · renovación efectiva | Secure Token 200, token distinto del mismo UID y API protegida autorizada. Se adelantó el reloj del navegador. | Emulador PASS. Renovación por espera natural en Safari con Google OAuth NOT_TESTED. |
| UAT-04 | PASS | Salida explícita global y borrador descartado con Email/Password. | Emulador PASS y salida global reportada en Safari real. |
| UAT-05 | PASS | Filtros, estimaciones explícitas, falta de cobertura y CSV coherentes. | Emulador PASS. Descarga CSV en Safari físico NOT_TESTED. |
| UAT-06 | PASS | Teclado, fecha local y borde de mes en Chromium. | Chromium, Firefox y WebKit emulados PASS. Interacción táctil y foco en Safari físico NOT_TESTED. |
| UAT-07 | PASS · cobertura combinada | Alta en cero y creación auditada de la cuenta sintética por $1,000. | Recalibración y límite de replay PASS en emulador. Recalibración remota NOT_TESTED. |
| UAT-08 | PASS | Tarjeta creada/editada, compra pendiente de $75 y contabilización única. Deuda oficial y proyectada verificadas. | PASS en emulador. Creación, compra pendiente y contabilización reportadas manualmente. |
| UAT-09 | PASS | Retiro propio de $40 en estado independiente y pago externo de $20 sin débito bancario adicional. | PASS en emulador. Retiro propio confirmado manualmente sin doble débito. |
| UAT-10 | PASS | Ingreso $30, débito $10, incremento neto $20 y auditoría. | PASS en emulador. |
| UAT-11 | PASS | Financiamiento parcial, reserva de $35 a cinco días, interés y comisión, anticipo y liquidación. | PASS en emulador, incluidas variantes de calendario y cálculo. |
| UAT-12 | PASS | Ahorro $25, fijo parcial $50, reserva $145 y solapamiento $50. Sin débito por el cargo fijo a tarjeta. | PASS en emulador. |
| UAT-13 | BLOCKED · cierre natural | PASS para dos cierres sin cobertura y reconstrucción provisional con gasto $315, déficit generado de $215 y arrastre saliente −$215. | Emulador PASS para generación, arrastre, restauración y CSV. Falta relectura tras el cierre natural en staging. |
| UAT-14 | PASS · cliente anterior real en Chromium | El cliente legacy auténtico creó una fixture. v1 la adoptó sin duplicar fuente ni auditoría y la pestaña anterior recargó v1 conservando la sesión. | Reglas definitivas e inmutabilidad PASS en emulador. Safari físico se conserva como evidencia pendiente. |
| UAT-15 | BLOCKED · cambio real de cuenta | PASS para lectura propia, rechazo cruzado, no administrador y suspensión temporal. Firestore/API 200 → 403 → 200; escritura rechazada 403 durante suspensión. | Segunda identidad, cambio de cuenta y borrador privado PASS en emulador. Cambio de cuenta real en Safari NOT_TESTED. |

Los FAIL históricos de inicio de sesión y de las corridas [financiera](#corrida-financiera-uat-20261210-1866-01) y de lectura se conservan. En la primera lectura, UAT-03, UAT-05 y UAT-07 fallaron por solicitudes interceptadas que se cancelaban al cerrar o cambiar la página. Tras completar las solicitudes sin seguir redirecciones, los tres pasaron con las mismas aserciones. Evidencia local en `.uat-local/uat-read-attempt1/` y `.uat-local/acceptance-read-before-close.md`.

### Corrida uat-20261210-1866-final

Se verificaron dominio, franja, contrato v1, huella Firebase, UID y fuente de facturación antes de escribir. UAT-13 creó el límite con fecha corriente y un gasto de $125, usando auditoría v1. UAT-14 creó un gasto legacy de $25 y lo editó a $30 mediante el helper auditado. UAT-15 suspendió temporalmente solo el permiso del UID dedicado con precondición de versión, comprobó las tres denegaciones y restauró todos sus campos. Se compararon 23 documentos de la cuenta original y 74 de corridas anteriores por versión. Las 97 versiones siguen intactas. Se añadieron nueve documentos del UID dedicado, tres de negocio, tres eventos y tres enlaces. La cuenta original recibió cero documentos nuevos. Spark sigue sin facturación y el costo adicional fue $0. El informe de escritura está en `.uat-local/acceptance-transition.md`. El comando de suspensión se ejecutó con IAM del operador de staging, sin dar privilegios adicionales al UID de automatización.

## Plan de cierre de TASK-017 y TASK-018

[Procedimiento de la ventana y rollback de UAT-14/UAT-15](STAGING-CLIENT-TRANSITION.md).

1. **Cierre UAT-13 en solo lectura.** Tras el 15 de diciembre de 2026 en Nueva York, volver a consultar el informe con la identidad dedicada. Usar `UAT_CLOSED_RUN=uat-20261210-1866-final UAT_CLOSED_DAY=2026-12-10 UAT_CLOSED_GASTO=315` con el comando de lectura y `--grep 'cierre natural'`. El gasto esperado corresponde al inventario actual: si aparecen nuevos gastos legítimos, conciliarlos primero con las fuentes del período. Durante la quincena el caso queda BLOCKED. Comprobar el arrastre entrante de la quincena siguiente y conservar el desglose de límites estimados y ausentes.
2. **Una ventana de Vercel staging y Safari real.** Preparar un cliente anterior auténtico conservando su protocolo de escritura y aplicando solo el aislamiento de staging. Solicitar autorización para la secuencia de despliegues con `vercel.staging.json` sobre el mismo dominio, primero legacy y luego el SHA v1 publicado. Con autorización separada de escrituras, crear solo una fixture nueva y etiquetada con el UID dedicado. Mantener una pestaña legacy abierta durante el cambio. Verificar lectura y adopción auditada desde v1, sesión y versión al recargar la pestaña anterior, y ausencia de duplicaciones. Conservar reglas transitorias en staging y comprobar el rechazo de escrituras legacy con reglas definitivas en el emulador. Registrar los dos SHAs y la versión sana de respaldo.
3. **Una sesión manual en Mac e iPhone durante esa ventana.** Iniciar OAuth real y dejar una pestaña con un borrador sintético sin guardar. Mientras transcurre la vigencia del token, recorrer el calendario (teclado/foco en Mac y tacto en iPhone, borde de mes y quincena), descargar el CSV y revisar el selector corregido sin guardar la tarjeta. Al vencer el token de forma natural, volver a la app y consultar una API protegida. Confirmar renovación y mismo UID sin guardar tokens, y verificar el borrador en la otra pestaña. Después, cerrar sesión y cambiar de cuenta en el mismo contexto de Safari. Confirmar que ambas pestañas y una recarga muestran solo la sesión y el borrador que corresponden. Reutilizar las dos identidades de prueba si el cliente permite un inicio legítimo con ambas. Si el flujo requiere otra cuenta Google ya autorizada, dejar el caso pendiente hasta contar con ella o conseguir la autorización específica. [Lista de TASK-015](RELEASE-READINESS.md#aceptación-manual-requerida) · [Protocolo multipestaña](AUTH-MULTITAB-ACCEPTANCE.md).
4. **Push controlado, al final de la misma ventana si se autoriza.** Usar el modo manual existente, con proyecto/VAPID de staging, un único UID y un único dispositivo registrados para la prueba. Aprobar por separado configuración, envío y restauración del build sin push manual. Cron y evaluación automática siguen desactivados. Abrir una notificación sintética con pestaña abierta y, si el dispositivo lo permite, sin pestaña. Confirmar que abre el dominio y cliente v1 de staging y que respeta la sesión o pide autenticación. Retirar la credencial temporal y volver al build v1 con push manual deshabilitado. [Procedimiento y configuración](STAGING-CONFIGURATION.md#push-manual-opcional).

### Puertas de producción

| Clasificación | Criterio |
| --- | --- |
| Bloqueante | UAT-14 con ambos clientes reales y actualización de una pestaña previa. La transición y activación definitiva siguen las puertas, responsable, plazo y rollback de [AUDIT-ROLLOUT.md](AUDIT-ROLLOUT.md). |
| Bloqueante | UAT-15 hasta comprobar el cambio de cuenta real sin exposición de datos o borradores. Una pérdida de acceso, un borrador de otra cuenta o un cambio de fecha financiera observado en Safari también bloquea la salida. |
| Riesgo residual evaluable | Espera natural del token en Safari, dado el refresco real observado en Chromium y la persistencia OAuth manual. También la validación física de exportación, foco, apariencia y tacto si los flujos siguen usables y preservan fecha, importes y selección. |
| Riesgo residual evaluable | UAT-13 mientras falta el cierre natural, con evidencia emulada del traspaso y reconstrucción abierta en staging. Una discrepancia en el importe o un doble conteo del informe bloquean su salida. |
| Condicional | Abrir desde push es bloqueante si se publican recordatorios activos como parte del alcance. Podría registrarse como riesgo residual con los recordatorios deshabilitados y esa exclusión aprobada. |

Los riesgos residuales requieren aceptación explícita y conservan su estado de prueba. La CI del candidato es una puerta independiente. TASK-017 y TASK-018 siguen abiertas, producción permanece NO-GO y TASK-PUB-007 pendiente.
