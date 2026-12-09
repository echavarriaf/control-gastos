# TASK-015 — Evaluación del candidato de Presupuesto Felo

**Recomendación: NO-GO para producción.** El código candidato está publicado. El ruleset activo precede al contrato v1 y rechazaría sus escrituras cliente. Para avanzar hacen falta la aceptación manual en un entorno autorizado, la revisión del destino y su configuración, CI del candidato con resultado satisfactorio y un plan de transición aprobado con responsable y plazo de cierre. El expediente se prepara en la rama local `docs/release-candidate-readiness`.

## Candidato y validación

- Candidato `origin/feat/historical-biweekly-carry-over-report`, SHA `de105c002375c1e3acb869a5e2104ba9123a0cce`. Implementación `ddd42a8f7a4bef96ba38cfa22c5d4d688e317d85`. Ambos hashes se verificaron después de sus respectivos pushes. Entre ambos solo cambió documentación.
- `origin/main` verificada en `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. Es ancestro directo del candidato: 0 commits exclusivos de main y 35 del candidato, 134 archivos. Los commits registrados de TASK-001–014 y TASK-MGMT-001 están incluidos. TASK-PUB-007 conserva su aprobación pendiente.
- Validación local vigente de TASK-014: 579 unitarias, 7 pruebas de API emulada, 19 E2E (13 Chromium, 3 Firefox, 3 WebKit), lint, build, TypeScript y diff. Las 536 comprobaciones Firestore de TASK-012 cubren las dos fases, con reglas y dependencias idénticas; se conserva esa evidencia y se añadió la de API de lectura. `npm run audit:rules:check` pasó en el candidato.
- GitHub Actions: TASK-009, TASK-012 y TASK-013 tienen resultados satisfactorios registrados en TASKS. [Financial validation del SHA de TASK-014](https://github.com/echavarriaf/control-gastos/actions/runs/48400097142) estaba en progreso en la consulta puntual. Comprueba su conclusión antes de integrar y exige CI verde al SHA que se apruebe para desplegar.

## Revisión funcional y de seguridad

| Área | Evidencia y condición de aceptación |
| --- | --- |
| Tarjetas, reservas y banco | Confirmación en un clic conserva ID e historial. Compras pendientes quedan fuera de deuda y reserva oficiales. Emisor y banco son independientes y los pagos externos no retiran efectivo. Reconciliar disponible, ahorro, fijos, solapamiento y recalibración con un libro sintético conocido. |
| Cuotas | Principal financiado sustituye parte de la obligación existente. Las asignaciones son explícitas y los cargos contabilizados se separan de las estimaciones. Verificar anticipo, reversión y concurrencia; discrepancias dejan el disponible sin verificar. Un cliente anterior puede ignorar las cuotas y mostrar reservas/proyecciones incompatibles. |
| Arrastres y calendario | El informe es de lectura, reutiliza el motor y conserva deuda, caja y reservas. Separa generación positiva/negativa de arrastres reconstruidos. La cadena v1 delimita la cobertura de límites; opt-in estimado y períodos no disponibles son distintos. Verificar cambio de quincena, zona horaria, CSV y pantalla móvil. |
| Auditoría y documentos legacy | Escrituras compatibles agrupan fuente, evento y enlace. Se conserva creación original; falta de estado de tarjeta se interpreta como contabilizada y se conserva inferencia bancaria legacy. Las pruebas usan fixtures de documentos antiguos y transiciones sin migración masiva. Falta aceptación sobre muestras anonimizadas autorizadas que representen la población productiva. |
| Acceso y aislamiento | Auth de Firebase y autorización activa para datos del propietario. Las APIs de cuotas y arrastres verifican revocación y toman el UID del token; las consultas quedan dentro de su namespace. La escritura Admin de planes conserva revisiones y auditoría atómica. Las reglas deniegan acceso directo a las nuevas colecciones de planes mediante el cierre por defecto. Admin/IAM queda fuera de las garantías de reglas. |

## Destinos y recursos

Se consultaron reglas e índices como metadatos de `control-gastos-f89e4`. El ruleset activo `ecf5f576-ef60-4c74-a5a2-641a30183e28` coincide byte por byte con TASK-011 (`85fb229`).

| Artefacto | SHA-256 |
| --- | --- |
| Activo TASK-011 | `cb91dcb6643a3c37f85aec01aa3a97e9f201e4a8a80e16761c0d6d00c5029db9` |
| Transición | `c34c4069c9d0111a7b7787fbd07e9d052b7e3de405251520bab9351fc7ae04a0` |
| Definitivo | `f035df6db9224492ee3d550a9de96a2bdec5237e6dbbc9b63341532b9606e037` |

La transición incorpora enlace y eventos v1, añade categorías al contrato y conserva compatibilidad temporal de escrituras anteriores. Las reglas definitivas cambian el literal de obligatoriedad y cierran las escrituras sin enlace válido. No hay cambios de índices en Git. La consulta de metadatos de producción devolvió cero índices compuestos y cero excepciones de campo. La API nueva usa un filtro simple y paginación por ID; verificar su consulta con datos representativos en el entorno de prueba.

Se verificaron nombres y presencia local sin imprimir valores. Cliente requiere `NEXT_PUBLIC_FIREBASE_{API_KEY,AUTH_DOMAIN,PROJECT_ID,MESSAGING_SENDER_ID,APP_ID}`; revisar `STORAGE_BUCKET` y `VAPID_KEY` para configuración y mensajería. Servidor requiere `FIREBASE_ADMIN_{PROJECT_ID,CLIENT_EMAIL,PRIVATE_KEY}`; cron requiere `CRON_SECRET`. Validar `NEXT_PUBLIC_APP_URL`, dominio OAuth, rewrite, FCM y `VERCEL_GIT_COMMIT_SHA`. El proyecto local cliente/Admin coincide con el destino esperado y no usa emuladores por variables locales. Revisar presencia y destino en Vercel con operador autorizado, incluidos Preview y Production, acceso privado, alcance de la cuenta Admin y plan/cuota para el cron `0 12 * * *`. Ningún valor de credencial forma parte del expediente.

## Riesgos y hallazgos de seguimiento

- **P1, bloqueante — compatibilidad de lanzamiento.** El ruleset actual no admite escrituras auditadas v1. Confirmar transición, comportamiento tanto de clientes antiguos como nuevos y activación final antes de considerar cerrado TASK-PUB-007.
- **P1, puerta de lanzamiento — evidencia de destino.** Pendientes CI final, aceptación manual, entorno Vercel y prueba de versiones antiguas y documentos representativos. Asignar responsable, ventana, estrategia de parada de escrituras y versión de respaldo compatible v1.
- **P2, seguir por separado — volumen de historial.** El informe pagina lecturas, pero conserva gastos anteriores e itera el motor por período. La prueba cubre 510 documentos; medir latencia/coste con un volumen representativo y registrar fallo si excede el presupuesto acordado.
- **P1 para aprobación de salida — INV-001.** Reproducida en Chromium con Auth y Firestore emulados: 2/2 con reloj fijo y 1/2 con reloj real. Al abrir o recargar otra pestaña del mismo contexto, la primera volvió a “Continuar con Google” y desapareció el formulario con borrador; la segunda seguía autenticada. En el intento restante se conservó el borrador y la sesión sobrevivió a recargar ambas pestañas. El reloj fijo no es condición necesaria. Causa y alcance con Google real aún pendientes. Exigir una prueba satisfactoria en entorno aislado con OAuth real antes de recomendar producción. Si se reproduce allí, corregir en INV-001 y comprobar regresión antes de avanzar.

### Reproducción de INV-001

En Chromium con Auth/Firestore demo, iniciar sesión y autorizar un usuario sintético, entrar en «Comida y Gas» y escribir una descripción sin guardar. Abrir otra página del mismo BrowserContext, navegar a la raíz y esperar que muestre las pestañas del dashboard. Comprobar el borrador en la primera, recargar la segunda y volver a comprobarlo. Repetir por contexto con y sin reloj fijo. El primer intento exploratorio falló antes de abrir la segunda pestaña por omitir la navegación a «Comida y Gas» y se descartó. No se cambió la autenticación ni se incluyó la prueba exploratoria en el candidato.

## Aceptación manual requerida

Realizar primero con datos sintéticos, cuentas autorizadas separadas y entorno de prueba aislado. Registrar navegador, dispositivo, commit, versión, resultado y referencias sin información financiera personal.

- [ ] Chrome y Firefox de escritorio, Safari real y móvil iOS/Android. Verificar foco, controles del calendario, teclado, fechas borde de mes/quincena y descarga CSV.
- [ ] OAuth real, solicitud/aprobación, usuario suspendido, persistencia por recarga, dos pestañas simultáneas y borrador sin guardar. Verificar aislamiento entre dos cuentas de prueba. Probar apertura desde push y actualización de una pestaña anterior.
- [ ] Compra pendiente → contabilizada, pago propio contabilizado con retiro pendiente y la combinación inversa, pago externo, fijos, ahorro y recalibración. Comparar importes esperados y fecha/estado de cada operación.
- [ ] Cuota sin interés, con intereses/comisión y calendario emisor. Comparar deuda oficial, reserva a cinco días, proyección, asignación explícita, liquidación y corrección.
- [ ] Informe con excedente, déficit, cero, arrastre entre quincenas, cambios de límite, cobertura ausente, estimación, edición/restauración y CSV. Comparar vista con mismo rango y zona horaria.
- [ ] Con reglas transitorias, verificar edición legacy y escritura v1; con definitivas, comprobar rechazo de pestaña anterior y éxito v1. Comprobar fuente/evento/enlace, restauración e invariantes en registros sintéticos. Verificar push/cron sin notificar usuarios reales.

## Publicación y rollback

1. Cerrar puertas pendientes. Congelar SHA y destino, revisar CI y checklist, registrar el despliegue Vercel anterior, ruleset anterior, responsables, criterios de parada y plazo de salida de transición. Acordar cómo detener ediciones si falla el rollout. Si integrar a main dispara Vercel, configurar la coordinación antes del merge.
2. Con autorizaciones independientes, habilitar reglas transitorias **antes de servir el cliente v1** y verificar su SHA publicado. Integrar por GitHub y desplegar en Vercel el commit aprobado. Verificar commit y contrato 1 en `/api/version`, marcador HTML, OAuth, sesión recargada y matriz de aceptación autorizada.
3. Obtener aprobación específica para reglas definitivas solo con evidencia de cliente compatible y transición lista para cerrar. Verificar release por SHA, éxito v1 y rechazo de escritura anterior. Seguir las fases y límites de [AUDIT-ROLLOUT.md](AUDIT-ROLLOUT.md).
4. Si falla antes de la transición, detener el lanzamiento. Durante transición, detener el avance y conservar la versión compatible mientras se corrige. Antes de volver al cliente anterior, evaluar la interpretación de cuotas y liquidaciones ya registradas. Si no existe una versión compatible de respaldo, pausar edición y corregir hacia delante. Si venciera la ventana, detener escrituras/rollout y solicitar decisión.
5. Después de activar definitivas, preferir revertir a una versión que conserve v1 y el significado de los datos, o corregir hacia delante. Restaurar reglas anteriores requiere nueva autorización, comparación y ventana con cierre. Preservar documentos, eventos y enlaces. Verificar versión, reglas, lectura y escritura de prueba tras cualquier recuperación autorizada.
