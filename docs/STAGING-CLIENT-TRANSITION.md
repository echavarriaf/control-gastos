# Preparación local de UAT-14 y UAT-15

TASK-017 y TASK-018 siguen abiertas. Destino exclusivo `presupuesto-staging`, `presupuesto-staging.vercel.app` y Vercel `prj_4RhiwqXqxTaLacu7aAi8RXHms0h3`. Mantener Spark/Hobby y costo adicional $0. TASK-PUB-007 sigue pendiente.

## Clientes fijados

| Cliente | SHA Git | Contrato |
| --- | --- | --- |
| Legacy | `6dab6c7618cd1f7013985e8aafddc2cce11608bc` | Evento atómico anterior sin campo `version` ni enlace. |
| Candidato v1 publicado | `ceb12ef5fce72957936c1d3136b3c6469543a31a` | Fuente, evento v1 y enlace en una sola operación. |

El preparador `node scripts/prepare-uat-legacy.mjs` extrae Git en un directorio privado nuevo dentro de `.uat-local`. Verifica por bytes las fuentes del contrato legacy. El artefacto valida proyecto y host canónicos, coherencia Client/Admin y huella de la app web. Sustituye OAuth por el proxy al Firebase de staging, retira el worker, las rutas push/cron y la configuración Vercel legacy, e identifica el entorno y el SHA base en `/api/version`. El manifiesto `vercel.staging.json` del artefacto declara un build sin cron. No se suben `.env*`, `.next` ni sesiones.

Instalar el lockfile del artefacto con `npm ci`. Desde el repositorio, `node scripts/smoke-uat-legacy.mjs <artefacto>` compila con valores inertes y verifica manifiesto OAuth y chunks sin conexiones Firebase. Vercel debe recompilar con su configuración de staging ya validada. Usar la ruta exacta generada y registrar la identidad del artefacto y su release Vercel. Para v1, corroborar el SHA por los metadatos de Vercel cuando `/api/version` no lo exponga. La preparación local de push es un cambio posterior al v1 fijado para UAT-14.

## Antes de la ventana

- Verificar los IDs de Vercel/Firebase, el alias, Spark/Hobby, cron deshabilitado y la igualdad de las reglas activas con `firestore.transition.rules`. Capturar el ID del deployment sano, su SHA y el release de reglas. Mantener un inventario por versión de los 23 documentos originales y de las corridas previas del UID dedicado.
- Usar un ID de corrida único. Autorizar de forma explícita los despliegues legacy/v1 y la escritura de una única fixture nueva en el UID dedicado, incluido su cambio posterior. Si el candidato v1 fijado cambia, actualizar previamente el SHA esperado por el verificador. Mantener las reglas definitivas en el emulador.
- Sin instalar servicios, dejar una comprobación de solo lectura el **16 de diciembre de 2026, 09:00 EST (America/New_York)** para UAT-13. Usar el ID, la fecha y el monto del [plan de arrastres](STAGING-AUTOMATED-UAT.md#plan-de-cierre-de-task-017-y-task-018). Comparar arrastre saliente y entrante. La fecha es una entrada documental: la ejecución debe lanzarse localmente llegado el momento.

## Una sesión de aceptación

1. Con autorización Vercel, desplegar el artefacto legacy desde su directorio, usando su `vercel.staging.json` y el ID del proyecto aislado. Verificar en HTTPS el SHA, `auditContract: 0`, Firebase de staging y ausencia de rutas cron, push y worker. Abrir una pestaña legacy y conservarla. Con la identidad dedicada y el flujo normal del navegador, crear un débito de **$25** con descripción `<ID> transición real UAT-14`. Ejecutar el verificador de solo lectura en fase `legacy`. Debe comprobar una sola fuente, un evento sin versión y ausencia de enlace, y guardar los identificadores y la fecha de creación en un archivo local privado.
2. Desplegar el candidato v1 fijado en el mismo dominio mediante su `vercel.staging.json`. Comprobar SHA, contrato y sesión en una pestaña nueva. Editar el mismo registro a **$30** conservando su descripción. Volver a guardar los mismos datos si la interfaz permite una operación sin cambios. Ejecutar el verificador en fase `v1`. Debe conservar ID y fecha original, encontrar una sola fuente y dos eventos (el anterior y una sola adopción v1) y verificar el enlace al segundo. Recargar la pestaña previa y comprobar que pasa al cliente v1 sin reautenticación innecesaria. Comparar el inventario posterior con el inicial para detectar cambios fuera de la fixture.
3. En la misma ventana, usar Safari real en Mac/iPhone con OAuth, borrador y espera natural del token. Mientras se espera, comprobar foco, tacto, bordes de mes/quincena, exportación CSV y el selector corregido. Para UAT-15, cerrar sesión desde una pestaña y probar el cambio real de cuenta en ese mismo perfil.
4. Si se autoriza el push controlado, usar el build temporal con el [destino de una instalación](STAGING-CONFIGURATION.md#push-manual-opcional). Abrir la notificación y confirmar la sesión, la versión y el host. Restaurar v1 con push manual desactivado antes de terminar la misma ventana.

### Verificador de UAT-14 y evidencia

```sh
UAT_MODE=client-rollout UAT_CLIENT_PHASE=legacy UAT_RUN_ID=<id> UAT_VERCEL_VERIFIED_SHA=<sha> npm run test:uat
UAT_MODE=client-rollout UAT_CLIENT_PHASE=v1 UAT_RUN_ID=<mismo-id> UAT_VERCEL_VERIFIED_SHA=<sha> npm run test:uat
```

Usa las credenciales locales protegidas y la huella independiente `UAT_FIREBASE_WEB_API_KEY_SHA256`. Autentica con el SDK oficial, verifica el UID, proyecto, marcador y contrato, y solo lee la fixture y sus eventos. Los informes se conservan separados en `.uat-local`. La evidencia de Chromium y la aceptación física de Safari se registran por separado.

### Cambio de cuenta en Safari sin segunda cuenta Google

El formulario temporal está preparado solo localmente en `test/uat15-staging-password-form`. Permanece deshabilitado por defecto. Un build futuro requeriría `NEXT_PUBLIC_STAGING_UAT_PASSWORD=true` y `NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID` con el UID dedicado existente. El build rechaza estos ajustes en otro proyecto u origen y el navegador confirma el dominio HTTPS real antes de enviar las credenciales. El operador las introduce desde su gestor local. El SDK oficial autentica y bloquea un UID inesperado antes de cambiar la sesión. El mismo Firebase Auth, su persistencia y la comprobación existente de `allowedUsers` siguen determinando el acceso. El formulario no crea cuentas ni usa tokens importados, Admin SDK o endpoints de acceso nuevos.

Con autorización posterior y en el mismo perfil Safari, comprobar primero OAuth y guardar un borrador local, cerrar sesión desde la otra pestaña, entrar con la identidad Email/Password existente y confirmar que en ambas pestañas solo se ven sus datos y que el borrador anterior no aparece. Recargar, cerrar sesión y volver a Google. Para retirar la prueba, quitar ambas variables públicas y restaurar v1 sin el formulario. La página interceptada de Playwright solo aporta evidencia automatizada separada. El formulario sigue pendiente de revisión y despliegue. [Autenticación Email/Password de Firebase](https://firebase.google.com/docs/auth/web/password-auth).

## Resultado de la ventana UAT-14

**PASS en staging real, Chromium 159.0.8154.6**. Safari físico queda fuera de este resultado.

Se verificaron READY, el alias canónico, Firebase exclusivo de staging, OAuth y cron/push deshabilitados en los dos despliegues. La preparación se publicó como `ae0b371`, con CI exitosa. El candidato v1 había pasado CI antes de mover el alias.

| Fase | Deployment | Resultado |
| --- | --- | --- |
| Legacy `6dab6c7` | `dpl_E7wP3a9opbe4EBQouWugcZnGajKc` | Chromium creó una fixture nueva de $25, con un evento legacy y sin enlace v1. |
| v1 `ceb12ef` | `dpl_DXsJ3LN4QK88Ur392z6qM7hMx8pi` | Chromium editó la misma fixture a $30. La fuente y su fecha de creación se conservaron, el evento legacy siguió intacto y se registraron exactamente un evento v1 y un enlace. |

La pestaña anterior recargó los paquetes v1 y conservó la sesión. La última aserción inicial buscó el botón de edición sin abrir la vista **Comida y Gas**, porque v1 vuelve a Gastos fijos al recargar. La revalidación abrió la vista correcta y confirmó en solo lectura la fixture y el importe. Se conservó el FAIL inicial en `.uat-local/uat14-first-attempt.md` y el PASS de solo lectura en `.uat-local/acceptance-client-rollout-v1.md`. La limitación de la aserción no exigió rollback ni repetir escrituras.

Corrida `uat-legacy-b72c4a61f90d`. Coincidieron las 23 versiones de la cuenta original y las 83 anteriores del UID dedicado. Se añadieron cuatro documentos, una fuente, dos eventos y un enlace. Staging sigue en v1 READY, sin facturación ni cambios de reglas. Vercel de producción y `main` siguen intactos. UAT-15 en Safari, UAT-13 tras el cierre natural y la prueba push permanecen pendientes.

## Ventana de aceptación UAT-15 en Safari

El build temporal sale únicamente de `test/uat15-staging-password-form` con CI satisfactoria. Las dos variables públicas del formulario se aplican solo a ese deployment. La rama temporal queda fuera de la integración a producción y el punto de retorno es `dpl_DXsJ3LN4QK88Ur392z6qM7hMx8pi` (`ceb12ef`), sin formulario. Cron y push permanecen desactivados.

**Evidencia automatizada previa.** `b8f79ad`, deployment `dpl_CG4XrdzxvGvoWVoYkSSBsgkWCX72`. El subconjunto automatizado pasó en Chromium 159.0.8154.6 y WebKit 27.2, también con iPhone simulado. Cero escrituras y cero altas al comparar las 110 versiones de los dos usuarios. Se conserva el informe local en `.uat-local/acceptance-uat15-browser.md`. [CI satisfactoria previa](https://github.com/echavarriaf/control-gastos/actions/runs/48684613302).

1. En [staging](https://presupuesto-staging.vercel.app), iniciar sesión con Google en Safari Mac y iPhone. En cada dispositivo abrir una segunda pestaña, dejar en la primera un gasto de prueba **sin guardar** y recargar la segunda. Confirmar que ambas conservan la cuenta y que el texto de prueba sigue en la primera.
2. Mientras transcurre la vigencia del token, abrir el calendario de un formulario sin guardar. En Mac, verificar foco y teclado; en iPhone, que el popover entre en pantalla y responda al tacto. Seleccionar fechas a ambos lados del final del mes y cancelar. En **Tarjetas → Administrar → Agregar tarjeta**, comparar la altura y el foco de **Estrategia de pago** con **Nombre** y comprobar la sincronización con la tarjeta de estrategia. Cerrar sin guardar. Descargar el CSV de **Historial de arrastres** y comparar encabezados, fechas y un importe con el rango en pantalla. Conservar el CSV local.
3. Tras una espera natural de aproximadamente una hora desde el inicio de sesión, volver a la segunda pestaña y abrir **Historial de arrastres**. En Safari Mac, si es posible, observar únicamente que la petición a Secure Token devuelve HTTP 200 y que el informe se carga; no abrir cuerpos ni encabezados. En iPhone, el informe y el borrador prueban continuidad observable. La renovación solo contará como verificada si se observa el intercambio efectivo.
4. Cerrar sesión desde la segunda pestaña. Confirmar que ambas vuelven al login. Usar **Acceso de aceptación en staging** con la cuenta dedicada desde el gestor local de credenciales. Comprobar en ambas pestañas que aparece la cuenta dedicada y solo sus datos de prueba, que el borrador anterior desapareció y que una recarga conserva el resultado. Cerrar sesión y volver a entrar con Google para comprobar el regreso. Registrar Mac/iPhone y resultado por cada paso, sin adjuntar credenciales, volcados de red ni CSV privados.
5. Al terminar, comparar el inventario por versión con la toma previa y restaurar el deployment sano `ceb12ef`. Verificar HTTPS, SHA, login Google, ausencia del formulario y cron/push desactivados.

La prueba de apertura desde push queda para autorización independiente indicando UID y una instalación, configuración temporal, permiso FCM si falta, un único envío y retirada de la configuración. [Procedimiento](STAGING-CONFIGURATION.md#push-manual-opcional).

### Evidencia manual y cierre de UAT-15

El usuario confirmó **20 comprobaciones PASS en Safari físico**, diez en Mac y las mismas diez en iPhone. El resultado manual corresponde al deployment temporal `b8f79ad`.

| Comprobación | Mac | iPhone |
| --- | --- | --- |
| Google OAuth | PASS | PASS |
| Persistencia del borrador | PASS | PASS |
| Calendario y cambio de mes | PASS | PASS |
| Descarga y comparación del CSV | PASS | PASS |
| Altura, foco y funcionamiento del selector de estrategia | PASS | PASS |
| Continuidad de sesión | PASS | PASS |
| Cierre global de sesión | PASS | PASS |
| Inicio con la cuenta de automatización | PASS | PASS |
| Aislamiento de datos y borradores | PASS | PASS |
| Regreso a la cuenta de Google | PASS | PASS |

UAT-15 queda **PASS** por el cambio real entre cuentas, el aislamiento confirmado en Safari y las pruebas previas de denegación cruzada y suspensión. BUG-UAT-001 queda cerrado. La continuidad de sesión está confirmada. La renovación natural efectiva sigue **pendiente en UAT-03** hasta observar el intercambio Secure Token. La comparación posterior confirmó 23 documentos de la cuenta original y 87 del UID dedicado sin cambios de versión ni nuevos registros.

Se restauró `ceb12ef` mediante rollback al deployment `dpl_DXsJ3LN4QK88Ur392z6qM7hMx8pi`. El alias canónico está READY; cron y push están desactivados. El formulario no aparece en una sesión nueva. Las variables temporales eran exclusivas del deployment de prueba y la inspección confirmó que no se añadieron al proyecto. Tras la restauración, el proxy de Firebase coincidió byte a byte con staging. El botón de Google inició la navegación con callback de staging y Firebase respondió 200 en configuración del proyecto y creación de la URI. La comprobación se detuvo antes de autenticar, reutilizando la evidencia manual de OAuth para el acceso completo.

## Rollback

Detener escrituras si sale un marcador o usuario incorrecto, desaparece la auditoría, hay duplicación, o la pestaña anterior conserva un estado financiero incompatible. Mantener intactos la fixture, sus eventos y el resto de documentos. Con autorización de rollback, restaurar el alias únicamente al deployment sano capturado al inicio, preferentemente v1 y sin push manual. Revocar el permiso FCM temporal y el secreto de prueba si se concedieron. Verificar alias HTTPS, SHA y ambiente, Firebase Auth y lectura de una fixture, y estado deshabilitado de cron/push. Si la última versión sana no interpreta los datos existentes, mantener las escrituras detenidas y corregir antes de reabrir. La transición mantiene las mismas reglas durante toda la ventana. [Rollout y rollback de auditoría](AUDIT-ROLLOUT.md).
