# Configuración ejecutable de staging

Usar checkout limpio de TASK-017 y una configuración independiente para cada build. Vercel requiere publicar esta variante mediante `vercel.staging.json`, que no declara cron y ejecuta `npm run build:staging`. La preparación y las pruebas locales no crean recursos. Para las fases remotas seguir las aprobaciones de [STAGING-UAT.md](STAGING-UAT.md).

Tras aprobar el despliegue, verificar el ID del proyecto Vercel aislado y seleccionar explícitamente ese proyecto y `--local-config vercel.staging.json` en `vercel deploy`. Usar el dominio autorizado de staging durante toda la aceptación. [Opciones de Vercel CLI](https://vercel.com/docs/cli/global-options)

## Variables para el proyecto aislado

Configurar estas variables en el destino de staging y en el entorno del comando local. Los siguientes son marcadores de ejemplo. El ID real se fija una vez validado en la consola de Firebase y el host es el dominio HTTPS de Vercel reservado para staging.

```dotenv
APP_ENV=staging
NEXT_PUBLIC_APP_ENV=staging
STAGING_FIREBASE_PROJECT_ID=presupuesto-felo-stg-ejemplo
STAGING_APP_HOST=presupuesto-felo-stg-ejemplo.vercel.app
NEXT_PUBLIC_APP_URL=https://presupuesto-felo-stg-ejemplo.vercel.app
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=presupuesto-felo-stg-ejemplo.vercel.app
NEXT_PUBLIC_FIREBASE_PROJECT_ID=presupuesto-felo-stg-ejemplo
FIREBASE_ADMIN_PROJECT_ID=presupuesto-felo-stg-ejemplo
NEXT_PUBLIC_FIREBASE_API_KEY=<clave-publica-app-web-del-proyecto-staging>
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=<sender-del-proyecto-staging>
NEXT_PUBLIC_FIREBASE_APP_ID=<app-web-del-proyecto-staging>
STAGING_FIREBASE_WEB_API_KEY_SHA256=<huella-de-la-clave-web-verificada-en-la-consola-de-staging>
FIREBASE_ADMIN_CLIENT_EMAIL=<cuenta-admin-del-proyecto-staging>
FIREBASE_ADMIN_PRIVATE_KEY=<clave-servidor-solo-inyectada-en-staging>
NEXT_PUBLIC_STAGING_MANUAL_PUSH=false
```

Calcular la huella SHA-256 del valor exacto de la clave pública web copiada de la consola de **staging**, sin espacio ni salto final. Guardarla aparte como verificación independiente del valor que se inyecta al build. Confirmar que número de proyecto, app web, cuenta de servicio e IAM pertenecen al mismo proyecto y que la identidad está autorizada exclusivamente en staging. No copiar credenciales de la configuración productiva. Dejar ausentes `CRON_SECRET`, el bucket y las variables de emulador o VAPID. Configurar el cliente antiguo en el mismo host con su propio build aislado y comprobar esos mismos destinos antes de servirlo.

El build y Admin validan el modo, los proyectos, el dominio y las credenciales de staging. `/api/version` identifica el entorno en ejecución y la interfaz muestra una franja Staging. El rewrite deriva el destino OAuth del ID del proyecto. Verificar en el navegador el host de OAuth y el proyecto del token Firebase en una sesión de prueba. El worker obtiene únicamente configuración web mediante `/api/push/worker-config`, sin credenciales Admin y con caché desactivada.

En el build legacy, aplicar el proxy al proyecto de staging y retirar el worker hardcodeado, el registro push y el cron de ese build antes de servirlo. Conservar el protocolo de escritura legacy para que la comparación pruebe ambos contratos.

## Producción

El modo predeterminado conserva la configuración productiva existente. Se pueden fijar `APP_ENV=production` y `NEXT_PUBLIC_APP_ENV=production` explícitamente en el destino de producción. Mantener las variables Firebase, el origen OAuth y el cron diario de `vercel.json`. Retirar el rewrite equivalente del panel de Vercel si se hubiera duplicado manualmente. Revisar una actualización del worker en una pestaña anterior con el cliente de pruebas antes de la integración. En Vercel Preview el modo staging es obligatorio.

## Push manual opcional

Solo con aprobación de la prueba, configurar en el proyecto staging `NEXT_PUBLIC_STAGING_MANUAL_PUSH=true`, su VAPID, `STAGING_PUSH_TEST_UID` con el UID de automatización existente, `STAGING_PUSH_TEST_INSTALLATION_ID` con el identificador de instalación de un dispositivo y `STAGING_PUSH_TEST_SECRET` con un valor aleatorio de al menos 32 caracteres. Guardar los valores sensibles en el gestor de secretos. En un dispositivo sin registro previo, el primer build puede usar una instalación sintética no registrada: permite registrar un solo dispositivo sin poder enviarle mensajes todavía. Después de verificar en Firestore el registro activo y su UID, sustituir el identificador y aplicar la configuración al build autorizado. Antes de abrir la ventana, verificar que Cloud Messaging está disponible en el plan existente y que la cuenta de servicio de staging tiene `cloudmessaging.messages.create`. Si falta, autorizar por separado el permiso mínimo temporal de staging; abortar si requiere facturación. [Permisos de FCM](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging).

Un solo `POST /api/push/test` autorizado por el operador, en el host canónico con el `Origin` y bearer correspondientes, consulta exclusivamente el documento de esa instalación y verifica que siga activo y pertenezca al UID fijado. La ruta de staging envía una única solicitud FCM v1 sin reintentos. Un resultado incierto por timeout o un error HTTP detiene la prueba. Cron y evaluación automática siguen desactivados. Confirmar una entrega, abrirla y revisar el dominio, build y estado de sesión. Después restaurar el build v1 con push manual deshabilitado, comprobar los 404 de cron, evaluación y envío, y retirar secreto y permiso temporal si se añadieron. Mantener los registros anteriores y usar solo datos sintéticos.

## Datos sintéticos y resultados esperados

Crear las entradas de [STAGING-SYNTHETIC-DATA.md](STAGING-SYNTHETIC-DATA.md) mediante la interfaz tras obtener acceso de prueba. Usar los eventos y enlaces creados por el cliente para verificar auditoría. Después ejecutar las matrices de TASK-015 y TASK-016 y registrar resultados por build, versión de navegador y dispositivo.
