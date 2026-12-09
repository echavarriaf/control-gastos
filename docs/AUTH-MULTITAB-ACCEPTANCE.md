# TASK-016 — Aceptación multipestaña con OAuth real

Esta lista está pendiente de ejecución. Usar un origen de prueba aislado, un proyecto Firebase de prueba con proveedor Google y dos cuentas sintéticas autorizadas. Preparar un usuario sin autorización y un operador capaz de aprobarlo. Asociar la evidencia al SHA y probar Chrome, Firefox, Safari real y un dispositivo móvil. Registrar resultados observables y códigos de error. Omitir tokens, cookies, datos de perfil y contenido privado de los borradores.

| Caso | Comprobación |
| --- | --- |
| Inicio y sincronización | Iniciar sesión en A. Escribir un gasto sintético sin guardarlo. Abrir B en el mismo perfil, recargar B y alternar o cerrar B. Verificar que A conserva cuenta, formulario y texto. Abrir C después del cierre. |
| Recarga y actualización | Recargar una pestaña sin editar; debe recuperar la cuenta y volver a verificar su autorización. Repetir tras actualizar desde el cliente anterior y documentar si una pestaña antigua necesita nuevo login. Guardar o descartar borradores antes de recargar su propia pestaña. |
| Renovación | Dejar que el token llegue a su ventana real de renovación, volver a la pestaña y consultar un informe. Comprobar éxito de la consulta y que el borrador en la otra pestaña sigue visible para el mismo usuario. |
| Solicitud y aprobación | Abrir dos pestañas para la cuenta sin acceso. Comprobar que ambas muestran una única solicitud y que los datos financieros siguen inaccesibles. Aprobar desde el operador de prueba y usar «Comprobar acceso». |
| Salida y cambio de cuenta | Salir explícitamente desde B. A y B deben volver al login y descartar la vista privada. Iniciar sesión con otra cuenta en B, abrir A y confirmar que no aparecen el borrador ni los datos de la cuenta anterior. Verificar que la cuenta previa no reaparece al recargar. |
| Bloqueo y revocación | En el proyecto aislado, revocar tokens y suspender autorización. Confirmar rechazo de API o reglas y ausencia de acceso tras recargar. Restaurar solo la configuración de prueba. |
| Retorno desde OAuth | Probar popup, cancelación y el flujo de redirección cuando el navegador bloquea el popup. Verificar dominios autorizados, handler OAuth y retorno a la cuenta correcta. |

La batería automatizada usa Google emulado, credenciales ficticias y renovación provocada por reloj local. OAuth real añade la configuración del dominio, el intercambio con el proveedor, políticas de almacenamiento y el comportamiento del navegador al redirigir. Registrar la aceptación real antes de recomendar producción. Aplicar el procedimiento de [auditoría](AUDIT-ROLLOUT.md) dentro de su autorización independiente.
