# TASK-012 — decisiones financieras previas a implementación

D1A, D2A, D3A y D4A aprobadas expresamente por el usuario. Implementación autorizada sobre `4f704a5` en `feat/credit-card-installment-plans`. Git, Firebase, Vercel y main conservan aprobaciones independientes.

## Evidencia y límites de lo deducible

- `src/lib/budget/credit-cards/summary.ts`: saldo oficial = fotografía inicial + compras/cargos fijos contabilizados − pagos contabilizados; el principal ya incluido no se agrega de nuevo. Su obligación principal actual usa saldoActual; no existe partición financiado/ordinario ni plan.
- `payment-coverage.ts`: cobertura por línea cronológica y obligación global, sin asignación de pagos a compras, cuotas, intereses o planes. `PagoTarjeta` identifica tarjeta/origen/estados independientes, no la distribución entre conceptos. Un pago general no demuestra qué compra quedó amortizada.
- `credit-card-payment-calendar.ts` y resumen: ventana existente ligada a corte, aproximadamente cinco días antes. `cash-flow-projection.ts` prevé deuda restante por tarjeta y retiros pendientes; sumar cuotas encima de esa previsión duplicaría dinero.
- `types.ts` almacena estrategias saldo_completo/pago_objetivo/pago_minimo, pero la ruta actual de summary/cobertura revisada no aplica una cuota del emisor ni usa esos campos para partir el financiamiento. La existencia de configuración no prueba que resuelva exigibilidad de planes. No ampliar TASK-012 para corregir estrategias ordinarias ajenas a su alcance.
- `card-payment-settlement.ts` y `payment-origin.ts`: estado del emisor gobierna deuda, banco gobierna efectivo; externo nunca consume cuenta operativa. Los pagos legacy y la frontera de recalibración mantienen su compatibilidad.
- `history/types.ts`, user-paths y reglas usan listas explícitas de entidades; cualquier modelo futuro necesita revisar persistencia, normalización, referencias, helpers/eventos/enlaces y ambas reglas. No se eligen colecciones/campos definitivos en esta fase; docs/AUDIT-ROLLOUT.md sigue obligatorio y sin activación autorizada.

## Restricciones ya resueltas, sin nueva pregunta

La asociación de un plan no aumenta el principal oficial existente, ni confirma compras pendientes, ni crea un pago/retiro. Intereses/cargos estimados solo son proyecciones; cargos reales se vinculan o registran una vez, con referencia inequívoca. Importe/calendario del emisor prevalece sobre estimación compatible. No se introduce asignación automática por antigüedad/proporción. Registrar una cuota no acredita liquidación bancaria ni modifica el estado del pago. Un pago pendiente del emisor no amortiza principal oficial anticipadamente.

La cuota incluida en un importe exigible comunicado por el emisor no se suma otra vez. La deuda ordinaria y el calendario existente mantienen sus reglas; capital futuro de un plan no se transforma por su sola existencia en retiro inmediato. Proyección debe separar esa porción del saldo ya previsto, no superponerla. La cobertura del corte debe distinguir obligación actual cubierta de saldo oficial total, sin exigir llegar a cero por capital de cuotas futuras.

Corrección/cancelación de una asociación incorrecta no elimina la compra ni borra deuda/cargos reales: se conserva historial y se corrige cada dato real mediante los flujos auditados. La deuda que deje de estar financiada deberá volver a clasificarse según la obligación real aplicable, mostrando el cambio de reserva antes de confirmar. Liquidación anticipada se registra con pago real y principal/costes confirmados; una cotización estimada no equivale a un pago ni produce una reversión de cargos. No se presume condonación de intereses, comisiones o devoluciones por cancelación. Los costes reales requieren evidencia del emisor y no se fabrican movimientos para cuadrar el plan.

## D1 — principal elegible y asociación parcial

**Decisión A aprobada. Cuestión evaluada:** permitir financiar una parte identificada de una compra ya contabilizada, además de compra completa/saldo elegible, o limitar la conversión de compras a su totalidad.

- **A (recomendada):** conversión total o parcial, con principal pendiente confirmado explícitamente por el usuario desde información del emisor. También saldo elegible ya incluido en la tarjeta; sin inferir a qué compra se aplicaron pagos generales. Cada parte solo puede quedar asociada una vez; importes ambiguos exigen conciliación antes de activar. Permite financiar el remanente de una compra sin crear deuda; añade control de porciones y de la separación entre principal y cargos.
- **B:** conversión de compras completas; un remanente parcial se registra como financiamiento de saldo elegible confirmado, sin atribuirlo a esa compra. Simplifica la asociación por compra, pero pierde trazabilidad de esa porción y no evita la necesidad de declarar saldo pendiente real.

El saldo global no basta para reconstruir principal por compra; no se fija un saldo elegible automático ni se reclasifica deuda sin confirmación. Una compra pendiente no activa principal oficial del plan; cualquier captura previa será provisional, sin alterar su semántica.

## D2 — evidencia de progreso y aplicación de pagos

**Decisión A aprobada. Cuestión evaluada:** si el avance de cuotas nuevas requiere enlazar un pago registrado o si basta una confirmación independiente del estado del plan por el emisor.

- **A (recomendada):** para avances nuevos, asociar explícitamente un PagoTarjeta contabilizado y el desglose de principal/cargos que corresponda; un mismo importe no se asigna dos veces. Para planes ya empezados, permitir una fotografía inicial de principal/cuotas restantes confirmada por el emisor, sin inventar pagos históricos. Sin desglose fiable, mostrar pendiente de conciliar en vez de presentar principal calculado como real. Es más trazable, pero requiere conciliar los pagos generales; banco y origen permanecen independientes.
- **B:** registrar avances por confirmación manual del emisor sin enlace obligatorio a un pago existente. Facilita importación y conciliación de planes externos/anteriores, pero puede haber diferencias entre progreso del plan y ledger oficial; deben quedar visibles y resolverse sin generar pagos automáticos.

En ambas opciones queda prohibida una distribución automática desconocida del emisor. Principal inicial, amortizaciones y cargos se distinguen de las fechas de retiro bancario.

## D3 — cuotas con vencimiento ajeno a la ventana habitual

**Decisión A aprobada. Cuestión evaluada:** cuándo reservar una cuota confirmada cuyo vencimiento requiere una salida antes de la ventana de corte de la tarjeta; no hay regla actual de calendario por plan.

- **A (recomendada):** extender solo para esas cuotas la preparación de cinco días antes de su vencimiento; mantener la ventana ordinaria de la tarjeta y las cuotas ya incluidas en su obligación, sin doble reserva. Aparta efectivo antes y reduce antes el disponible real; no es un retiro ni reserva todo el capital futuro.
- **B:** reservar esa cuota al vencer, manteniendo además la obligación que ya exija la ventana normal. Conserva más disponible hasta ese día, pero no prepara fondos con cinco días de anticipación para ese vencimiento especial.

El importe actual debe provenir de la obligación real/calendario confirmado y distinguir cuota ya incluida en mínimo/objetivo/estado de cuenta frente a adicional. Si se desconoce la inclusión no se asume cero ni se suman ambos importes: la obligación queda pendiente de conciliar. A no cambia el corte ni la regla de la deuda ordinaria; sí requiere autorización por su efecto adicional sobre disponibilidad.

## D4 — activación con datos estimados

**Decisión A aprobada. Cuestión evaluada:** si un plan puede cambiar la obligación reservada con un calendario todavía estimado o si esa activación requiere datos confirmados del emisor.

- **A (recomendada):** simulación/borrador con modelos sin interés, amortización, cargos fijos o calendario personalizado; método de tasa y periodicidad explícitos, sin fórmula universal ni valor por defecto que se haga pasar por cálculo del emisor. Activar/reclasificar obligación solo con principal, cuotas y vencimientos confirmados. Permite comparar coste estimado y real sin liberar dinero con una estimación; requiere confirmar datos antes de usar cuotas como obligación actual.
- **B:** admitir un plan activo con calendario estimado, etiquetando coste/proyección como provisionales y la obligación real/disponible como no verificados mientras falte confirmación. Permite seguirlo antes, pero reduce la certeza del presupuesto y nunca autoriza tratar interés estimado como deuda contabilizada.

Sin calendario confirmado no se reduce silenciosamente la reserva vigente de la deuda ordinaria; tampoco se oculta la incertidumbre con una cifra de disponible aparentemente definitiva. La convención de tasa (nominal/efectiva, periodicidad o cálculo particular) se toma del emisor o se elige explícitamente para una simulación identificada; no se impone una convención financiera común a todos los planes.

## Reglas aprobadas y ampliaciones

Las alternativas A anteriores son reglas vinculantes. La fotografía inicial confirmada incluye principal original/pendiente, cuotas completadas/restantes y costes pasados/pending; no crea transacciones ni recalcula balances anteriores. Se admiten varios planes por tarjeta y porciones distintas de una compra contabilizada. El progreso nuevo requiere pago y desglose verificables, nunca una distribución automática del saldo. La liquidación y anticipos usan importes/ajustes reales del emisor. Los borradores no participan en reservas, deuda ni proyecciones oficiales.

## Plan técnico de implementación

1. Dominio compartido `budget/installments`: esquema explícito, fechas locales, simulación nominal/efectiva con frecuencia elegida, calendario del emisor, fotografía, asignaciones, costes estimados/contabilizados y validación transversal de porciones/pagos. Principal ya presente no genera otra deuda.
2. Persistencia servidor `users/{uid}/planesCuotas` por API autenticada/usuario autorizado; transacciones Admin con fuente/evento v1/puntero y creación inmutable. Documento técnico por tarjeta serializa modificaciones concurrentes. Revisión de reglas: las colecciones nuevas permanecen denegadas a clientes; no activar TASK-PUB-007. Sin migración de datos legacy.
3. Integrar resumen/reserva y proyección reemplazando la porción financiada de la previsión ordinaria por sus cuotas, nunca sumándola dos veces. Solo cuotas confirmadas vencidas o a cinco días reservan; efectivo pendiente conserva estado/origen independientes. Ante referencias/capital inconciliables, no mostrar disponible verificado.
4. Hook de planes por sesión y sección compartida en tarjetas: crear/simular/activar, importar fotografía, calendario editable, asociar cargos ya registrados, asignar pagos/anticipos/liquidación, corregir y cancelar sin borrar deuda. Calendarios existentes conservados hasta TASK-013.
5. Pruebas de modelos, centavos, múltiples planes y porciones, pagos/estados/orígenes, reserva/proyección/recalibración, histórico, concurrencia/auditoría/aislamiento y UI/E2E. Después validación completa requerida y aprobación Git incluyendo cierre. Sin desplegar Firebase/Vercel/main.


## Contrato implementado y límites operativos

- `planesCuotas` almacena metadatos confirmados, fotografía y calendario, nunca otra copia de la deuda. No hay documentos legacy de esta entidad; ausencia de planes conserva la ruta anterior exactamente. Datos nuevos malformados/referencias inconciliables impiden mostrar disponible verificado y proyección.
- Cada pago contabilizado desde la fotografía requiere distribución explícitamente verificada por plan, incluso cuando su aplicación sea cero o ya estuviera recogido en la fotografía. Se confirma ID, importe y fecha; cambios posteriores invalidan la verificación. Se concilian los planes uno por uno manteniendo oculto el disponible hasta resolver todos, y los planes terminados no exigen revisar pagos nuevos ajenos.
- Las asignaciones se refieren a pagos existentes. El desglose agregado entre planes no supera el pago; solo el estado contabilizado amortiza, con independencia de origen y estado bancario. Las cuotas y porciones de compras se comprueban a centavos. Un pago anterior a la fotografía no vuelve a amortizar; importes iniciales excluyen los vínculos de la misma fecha, confirmados expresamente por el usuario.
- Los intereses/comisiones históricos pagados solo informan coste real pasado. Los pendientes de la fotografía y los cargos posteriores vinculados tienen que existir ya en el saldo oficial. Los cargos contabilizados pendientes vinculados deben quedar cubiertos por el calendario confirmado; de lo contrario se exige corregirlo o desvincular el cargo, conservándolo como deuda ordinaria. Un pago a costes exige vincular su cargo contabilizado; registrar/vincular cuota o cargo no crea otro movimiento. Los ajustes de movimientos reales se hacen mediante la edición/restauración auditada existente, sin condonar ni generar devoluciones automáticamente.
- La liquidación requiere principal exacto y costes contabilizados pendientes cubiertos; los importes y ajustes proceden del emisor. Las asignaciones anticipadas parciales apuntan a cuotas explícitas, con corrección manual del calendario si el emisor lo cambia. Una reversión de estados reabre obligaciones o exige conciliación; no borra evidencia.
- En tarjetas con planes activos se separa el saldo ordinario del principal/cargos financiados pendientes antes de sumar cuotas confirmadas exigibles (vencidas o a cinco días). No se suman cuota y su misma porción de saldo. Las compras ordinarias conservan la ventana habitual. La cobertura de la obligación actual no significa saldo oficial cero. Retiros pendientes propios y fondos enviados mantienen TASK-011.
- La proyección reemplaza deuda financiada por cuotas, reconoce fondos de pagos pendientes una vez por tarjeta y no usa una transferencia futura para cubrir un vencimiento anterior. El ahorro, los fijos/solapamiento, ingresos/ciclos y la recalibración siguen en sus cálculos existentes.
- La API verifica token revocado, autorización vigente, UID derivado del token, esquema y referencias locales. Revisión optimista evita sobrescribir correcciones; una transacción y un control por tarjeta impiden porciones/asignaciones concurrentes duplicadas. Fuente, evento v1 y puntero se guardan atómicamente. Cancelar conserva fuente e historial; las fechas de creación no se reemplazan.
- Lectura por API sin caché; la auditoría existente invalida los datos en tiempo real, con actualización al enfocar y respaldo periódico. Cambio de usuario oculta datos y desmonta el editor anterior. Fallos de carga no se interpretan como cero planes.
- Los recordatorios existentes conservan su calendario de corte, ajustando el importe a la obligación actual de planes. No se introduce un servicio nuevo de notificaciones por vencimiento de cuota.
- `firestore.rules` y transición mantienen denegadas las colecciones servidor; los tests prueban ambas fases. No hay reglas/índices/dependencias/configuración Firebase nuevos que publicar. Desplegar el código servidor requiere su autorización independiente de Vercel. TASK-PUB-007 continúa pendiente bajo AUDIT-ROLLOUT.
