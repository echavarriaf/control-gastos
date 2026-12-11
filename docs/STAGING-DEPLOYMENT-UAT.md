# TASK-017 — Despliegue de staging y aceptación

El primer despliegue de [presupuesto-staging.vercel.app](https://presupuesto-staging.vercel.app) quedó READY en `dpl_FKZC9BXRzAffpAprgfFpTnMFEPyC` desde `490f50e414128e679398c12d3c141ce9686ca9ef`. El identificador del proyecto Vercel es `prj_4RhiwqXqxTaLacu7aAi8RXHms0h3`. TASK-017 sigue abierta.

## Preparación del segundo despliegue

El operador sustituyó directamente en Vercel el Secret `FIREBASE_ADMIN_PRIVATE_KEY` por el PEM completo de la cuenta de staging. Cron Jobs se desactivó a nivel del proyecto el `2026-12-10T12:32:03.676Z`. Vercel puede conservar una definición en el inventario, pero el campo `crons.disabledAt` impide su programación. El endpoint de cron también responde 404. [Configuración de Vercel](https://vercel.com/docs/project-configuration/project-settings)

El redespliegue `dpl_u9U7ZdUAeVD6nASFCrPmX5zGFoqn` quedó READY en el mismo alias y SHA. Cron sigue desactivado. La prueba negativa llegó a la verificación de tokens de Firebase Admin y rechazó el token inválido. Queda pendiente validar Auth y Firestore con un token legítimo. Usar `meta.gitCommitSha` de Vercel para verificar el SHA, porque la variable de sistema que usa `/api/version` llega vacía en este despliegue CLI sin enlace Git.

## Mac y iPhone

1. En Safari de cada dispositivo, abrir el dominio HTTPS canónico y confirmar la franja **Staging · Solo datos de prueba**. Registrar versión de Safari y sistema. Mantener activas las protecciones normales de Safari.
2. Pulsar **Continuar con Google** con la cuenta de prueba. Si el navegador requiere redirección, confirmar que vuelve al mismo dominio. Para una cuenta sin permiso, comprobar que aparece **Solicitud de acceso enviada** y que el dashboard sigue cerrado. El primer inicio puede crear la solicitud normal de acceso. Abrir y recargar una segunda pestaña; comprobar que conserva el estado de acceso y que cerrar sesión en una también cierra la otra. Aquí termina la primera fase.
3. Tras autorización separada para aprobar los usuarios y preparar los datos de prueba, ejecutar [la matriz OAuth y multipestaña](AUTH-MULTITAB-ACCEPTANCE.md) y [la aceptación de lanzamiento](RELEASE-READINESS.md#aceptación-manual-requerida). Comprobar apertura y recarga de otra pestaña, renovación, conservación del borrador, cierre global y aislamiento entre cuentas.

## Rollback

Antes del primer despliegue, el alias de staging no tenía un deployment activo. Evitar volver al primer deployment `dpl_FKZC9BXRzAffpAprgfFpTnMFEPyC`: contiene el Secret anterior y Admin SDK no inicializa. Si hay que retirar el redespliegue actual sin otro destino sano, detener UAT y pedir autorización para retirar el alias o pausar solo staging. Si existe una versión sana, recuperarla exclusivamente en staging y verificar destino, cron y OAuth. La reversión de reglas Firebase requiere su propia autorización y usa la referencia anterior registrada en TASKS.
