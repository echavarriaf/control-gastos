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

Usa las credenciales locales protegidas y la huella independiente `UAT_FIREBASE_WEB_API_KEY_SHA256`. Autentica con el SDK oficial, verifica el UID, proyecto, marcador y contrato, y solo lee la fixture y sus eventos. Los dos informes se conservan separados en `.uat-local`. La escritura real del navegador, la recarga de una pestaña legacy y su interacción con Safari se mantienen pendientes hasta que se autorice la ventana.

### Cambio de cuenta en Safari sin segunda cuenta Google

Reutilizar la identidad Email/Password existente con `signInWithEmailAndPassword`, el mismo Firebase Auth y persistencia de la aplicación y su permiso `allowedUsers`. La alternativa recomendada para Mac y iPhone es un formulario ordinario en un build temporal exclusivo del dominio de staging. Sus credenciales se introducen localmente desde el gestor del operador. El formulario no usaría Admin SDK, tokens importados ni rutas nuevas de servidor. El aislamiento del build y una comprobación del host impedirían ofrecer ese flujo en producción. Tras la prueba se restaura v1 sin ese formulario. La página interceptada de Playwright sirve para la automatización, pero su evidencia no cubre Safari real ni un cambio de cuenta en el mismo contexto. El formulario temporal requiere preparación y autorización de su despliegue antes de usarlo. [Autenticación Email/Password de Firebase](https://firebase.google.com/docs/auth/web/password-auth).

## Rollback

Detener escrituras si sale un marcador o usuario incorrecto, desaparece la auditoría, hay duplicación, o la pestaña anterior conserva un estado financiero incompatible. Mantener intactos la fixture, sus eventos y el resto de documentos. Con autorización de rollback, restaurar el alias únicamente al deployment sano capturado al inicio, preferentemente v1 y sin push manual. Revocar el permiso FCM temporal y el secreto de prueba si se concedieron. Verificar alias HTTPS, SHA y ambiente, Firebase Auth y lectura de una fixture, y estado deshabilitado de cron/push. Si la última versión sana no interpreta los datos existentes, mantener las escrituras detenidas y corregir antes de reabrir. La transición mantiene las mismas reglas durante toda la ventana. [Rollout y rollback de auditoría](AUDIT-ROLLOUT.md).
