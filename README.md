# Presupuesto Felo · Control de gastos

Aplicación privada de presupuesto con ingresos recurrentes y manuales, compromisos fijos, gastos variables, tarjetas de crédito y una cuenta bancaria operativa. Cada usuario administra sus propios datos y necesita autorización para entrar.

Construida con Next.js 16, React 19, TypeScript, Tailwind CSS 4, Firebase Authentication, Firestore y Firebase Cloud Messaging. Las versiones y comandos exactos están en [package.json](package.json).

El baseline auditado es `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. Consulta el [inventario, riesgos y roadmap](ROADMAP.md) y los [hitos verificados](CHANGELOG.md). La auditoría comprueba el repositorio local, no el estado desplegado. Las reglas de trabajo, las aprobaciones y la creación obligatoria de una rama dedicada antes de cada funcionalidad, corrección o refactorización sustancial están en [AGENTS.md](AGENTS.md).

Para retomar el desarrollo, lee [AGENTS.md](AGENTS.md) y [TASKS.md](TASKS.md). El modo continuo permite especificar e implementar tareas secuencialmente desde requisitos existentes. La aprobación Git de cada implementación validada incluye su seguimiento documental de finalización limitado a esa tarea. Firebase y merge a main requieren autorizaciones independientes. Se continúa automáticamente con árbol listo y decisiones de publicación resueltas; un rechazo Git pausa la secuencia.

## Requisitos

- Node.js 22 o superior y npm.
- Un proyecto Firebase con Authentication (proveedor Google) y Firestore habilitados.
- Una cuenta de servicio Firebase Admin para las rutas de cuenta bancaria, planes de cuotas, administración y notificaciones.
- Java 21 o superior para las pruebas de reglas con el emulador incluido en Firebase CLI.
- JavaScript y almacenamiento del sitio habilitados en el navegador.

## Instalación

```bash
npm ci
cp .env.example .env.local
```

Completa `.env.local` en la raíz con los valores de tu proyecto. Reinicia el servidor después de modificarlo. Las variables `NEXT_PUBLIC_*` se incorporan al código del navegador durante el build.

| Variables | Uso |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Configuración Firebase del navegador. El arranque valida su presencia. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Bucket del proyecto. |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Clave pública Web Push para registrar notificaciones. |
| `NEXT_PUBLIC_APP_URL` | Origen de la aplicación, por ejemplo `http://localhost:3000`; usado por las comprobaciones de origen en rutas protegidas. |
| `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Credenciales exclusivas del servidor. La clave privada admite saltos de línea escapados como `\n`. |
| `CRON_SECRET` | Secreto que autentica la evaluación automática de alertas. |

No publiques `.env.local` ni credenciales Admin. [.env.example](.env.example) contiene únicamente campos de ejemplo.

Configura `localhost` y los dominios de despliegue como dominios autorizados en Firebase Authentication. Se usa acceso con Google mediante popup, con redirección como alternativa cuando el navegador bloquea la ventana.

Si utilizas otro proyecto Firebase, revisa también la configuración explícita de [public/firebase-messaging-sw.js](public/firebase-messaging-sw.js) y el destino `/__/auth/:path*` de [vercel.json](vercel.json): no se obtienen automáticamente de `.env.local`.

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). El servidor local utiliza el proyecto Firebase configurado: **no conecta automáticamente la aplicación al emulador**. Las pruebas de reglas sí utilizan un proyecto demo separado.

## Acceso y administración

1. Inicia sesión con Google. Si la cuenta aún no está autorizada, se crea una solicitud en `accessRequests/{uid}`.
2. Para entrar debe existir `allowedUsers/{uid}` con `activo: true`. El rol administrativo es `admin`; el normal es `usuario`.
3. Un administrador puede revisar solicitudes y administrar usuarios desde `/admin/usuarios`. Las API verifican el token, su revocación y el rol almacenado en Firestore.

Para el primer administrador, crea o autoriza primero su documento en `allowedUsers` desde un entorno de confianza. Después puedes inspeccionar la promoción con:

```bash
node --env-file=.env.local scripts/set-admin-role.mjs UID
```

Sin `--execute`, el script muestra los cambios previstos. Añade esa opción únicamente cuando quieras aplicar la promoción. Iniciar sesión con Google no concede autorización automáticamente.

## Modelo financiero

- **Cuenta de gastos:** representa efectivo bancario. Parte de un saldo inicial y su fecha; incluye depósitos, gastos bancarios, pagos fijos bancarios, pagos reales a tarjetas y movimientos manuales.
- **Recalibración:** conserva identificadores de movimientos ya incluidos en la fotografía del saldo para evitar contabilizarlos nuevamente. Los registros históricos se conservan.
- **Tarjetas:** una compra contabilizada aumenta deuda sin descontar inmediatamente efectivo del banco. Un pago reduce deuda solo cuando la tarjeta lo contabiliza. El retiro bancario tiene un estado independiente y reduce efectivo solo al completarse desde la cuenta configurada.
- **Compras pendientes:** se conservan e identifican en el historial y se pueden contabilizar con **Contabilizar** desde el historial o editando el mismo movimiento. No alteran saldos oficiales, cobertura del corte, pagos adicionales ni reservas/disponible de la cuenta operativa hasta contabilizarse. Sí pueden participar en importes explícitamente proyectados. Las compras históricas de tarjeta sin `estadoTarjeta` se interpretan como contabilizadas. TASK-003 corrigió F-01; la vista de tarjetas muestra por tarjeta y agregado compras pendientes, pagos pendientes en tarjeta y deuda proyectada. El consumo del presupuesto variable conserva su comportamiento existente.
- **Disponible real:** `saldoActual - totalComprometido`, donde `totalComprometido = reservasFijas + tarjetasReservadas - solapamiento + ahorroApartado`. Las reservas respetan la quincena presupuestaria y las ventanas de pago de tarjetas; no equivalen a toda la deuda existente. Solo se reserva el importe apartado en metas, no sus objetivos sin financiar.
- **Pagos fijos parciales:** mantienen la reserva completa del compromiso hasta completarlo. El solapamiento evita reservar dos veces lo que también corresponda a una tarjeta.

La recalibración lee la cuenta y las cinco colecciones de movimientos dentro de una transacción de Firestore. El saldo base y sus listas se confirman juntos o no se guarda ninguno. Las cuentas antiguas que necesitan completar esas listas también se actualizan dentro de una transacción, para que una lectura no sobrescriba una recalibración concurrente. Si coinciden dos recalibraciones, se procesan como operaciones completas; la que se confirme al final determina la fotografía vigente.

Las reglas de negocio y compatibilidad se detallan en [AGENTS.md](AGENTS.md). Los cálculos principales están en `src/lib/budget/`, incluidos `credit-cards/` y `expense-account/`; `src/hooks/useCreditCardSummaries.ts` conecta el dominio con React.

Al registrar o editar un pago a tarjeta se puede elegir la cuenta configurada u **Otra cuenta externa**. El origen externo reduce la deuda al contabilizarse, sin descontar efectivo de la cuenta configurada ni incluirse en su recalibración. No administra un saldo externo. El historial muestra el origen y los pagos anteriores sin `origenFondos` conservan la cuenta configurada como origen. El campo opcional acepta `cuenta_gastos` o `cuenta_externa`; TASK-004 excluye pagos externos pendientes de la reserva operativa, sin anticipar la reducción de deuda oficial. Las reglas de origen se comprobaron desplegadas durante la comparación de TASK-006; los campos bancarios nuevos de TASK-011 requieren su propia publicación, cuyo estado se mantiene en TASKS.

### Historial de cambios

**Historial de cambios** muestra cuándo se crearon o editaron movimientos, ingresos, tarjetas, compromisos fijos, metas de ahorro y configuraciones; también registra eliminaciones, recuperaciones y recalibraciones bancarias. **Ver cambios** presenta los valores anteriores y posteriores de montos, fechas, origen de fondos, estados y otros campos financieros. Se carga al abrirlo, en páginas de 20, con un botón para actualizar. Los cambios anteriores a esta versión, los hechos directamente en consola o scripts externos y las escrituras de clientes antiguos no se reconstruyen. La versión compatible con el contrato v1 incluye también categorías de tarjeta y sus cambios de orden; no reconstruye cambios anteriores.

Cada cambio realizado desde estos flujos de la aplicación se guarda junto a su entrada de historial en una transacción. Las entradas viven en `users/{uid}/historialCambios`: solo el propietario autorizado puede leerlas, y el navegador no puede modificarlas ni eliminarlas. Al crear entradas desde el cliente, las reglas comprueban el UID autenticado, la fecha del servidor y que ambas imágenes coincidan con el documento antes y después de la misma operación. Las eliminaciones, recuperaciones y recalibraciones se registran en las transacciones protegidas de Firebase Admin. La copia original de cada documento se conserva en el historial; las reparaciones de listas de la fotografía bancaria quedan registradas como cambios reales de configuración, sin crear movimientos de dinero.

Las ediciones leen el valor persistido más reciente y conservan la marca de creación. Si la comprobación de la imagen anterior detecta un conflicto concurrente, solo se reintenta tras verificar que el documento cambió realmente, con un máximo de tres intentos; no se reintentan denegaciones de permisos sobre datos sin cambios. Las actualizaciones de marcas de tiempo sin cambios financieros no generan entradas adicionales. Este historial no crea movimientos de dinero ni cambia saldos. El cliente v1 necesita primero las reglas transitorias compatibles; la exigencia definitiva se activa después de verificar el despliegue y actualizar los clientes, según [el procedimiento coordinado](docs/AUDIT-ROLLOUT.md). No necesita índices compuestos ni migraciones masivas.

### Metas de ahorro

En **Cuenta operativa → Metas de ahorro** se crean objetivos con nombre, importe, fecha opcional y notas. Cada meta comienza con un apartado de cero. **Apartar** reserva dinero de la misma cuenta, reduciendo el disponible sin modificar su saldo bancario, la deuda de tarjetas ni el historial de entradas y salidas. **Liberar apartado** revierte esa reserva, sin crear un depósito. Si se utiliza el dinero, el gasto o la salida real se registra por separado. La proyección distingue también el saldo bancario del saldo final sin usar el ahorro apartado.

El objetivo no genera reservas por sí solo. Una meta alcanzada conserva su apartado hasta liberarlo; para archivar hay que liberar primero todo el importe. Las metas archivadas quedan guardadas como registros inmutables y no se eliminan. Los aportes y liberaciones usan transacciones sobre el valor más reciente, con límites entre cero y el objetivo. El objetivo no puede reducirse por debajo del apartado existente. Los importes se redondean a centavos. Si las reservas superan el dinero de la cuenta, el disponible muestra el déficit, sin crear dinero ni reducir automáticamente otras reservas. Recalibrar el banco conserva los apartados existentes.

Los datos viven en `users/{uid}/metasAhorro`, con reglas de propietario autorizado, esquema explícito y marcas de tiempo. El listener carga todas las metas activas, sin un límite que pueda omitir reservas. Al cambiar de sesión se ocultan los datos anteriores; si la carga falla o contiene importes inválidos, se oculta el disponible hasta resolverlo. La creación requiere una Cuenta de gastos configurada. Es necesario publicar las reglas actualizadas antes de usar esta función; no requiere índices compuestos ni migrar datos anteriores. Los apartados son reservas internas, no transacciones bancarias exportables ni transferencias a una cuenta externa.

### Exportar a CSV / Excel

**Exportar a CSV / Excel** permite descargar movimientos detallados o un resumen por mes y quincena calendario. El intervalo empieza con el mes seleccionado y puede editarse, con un máximo inclusivo de 366 días por archivo. Se genera CSV UTF-8 con BOM, separador coma y registros CRLF, compatible con Excel; no es un archivo nativo `.xlsx`. Se conservan comillas, comas y saltos de línea de los textos y se neutralizan los textos que una hoja de cálculo podría interpretar como fórmulas.

La exportación incluye gastos, pagos de tarjetas, pagos fijos, movimientos manuales e ingresos, con IDs, categorías, estados, referencias, notas y origen de los pagos. Los ingresos recibidos se seleccionan por su fecha de recepción; los proyectados o cancelados, por la programada. Las fechas de calendario se mantienen literales y los instantes se convierten a la zona horaria del navegador. El historial anterior al saldo base se incluye cuando corresponde al intervalo; la papelera queda fuera.

El resumen separa mes, quincena, tipo, dirección, categorías, estado y origen. Sus totales son importes registrados, no saldos bancarios: las compras y los pagos de tarjetas no se mezclan como un único gasto. Los importes inválidos quedan vacíos en el detalle y se cuentan por separado en el resumen. Un intervalo vacío genera un CSV válido con encabezados.

La API `/api/export/movements` verifica el token y la autorización activa, y obtiene el UID exclusivamente del token. Hace consultas acotadas por fechas, incluyendo tanto texto histórico como marcas de tiempo nativas, paginadas de 500 en 500 sin truncar por cantidad de filas. Una transacción de solo lectura mantiene la misma fotografía durante la exportación. Las lecturas superpuestas se deduplican por colección e ID y solo se consultan los nombres de las tarjetas referenciadas del mismo usuario. El archivo se genera al solicitarlo, sin escrituras financieras ni almacenamiento de copias. No requiere publicar reglas o índices nuevos de Firebase.

### Deshacer eliminaciones

Los gastos, pagos de tarjetas, pagos fijos, ingresos y movimientos manuales eliminados desde la aplicación se envían a una papelera persistente. El aviso **Deshacer** permite recuperar la última eliminación; **Movimientos eliminados**, en el dashboard, permite consultar y recuperar otras, incluso después de recargar. La lista se carga al abrirla, en páginas de 20, y puede actualizarse manualmente. No se borran automáticamente las copias. No se pueden recuperar eliminaciones anteriores a esta función ni las realizadas directamente fuera de este flujo.

La API `/api/movements/trash` verifica el ID token, comprueba que no esté revocado y exige la autorización activa del propietario. Firebase Admin copia el documento original y lo elimina en una transacción; la recuperación crea el mismo ID con los datos exactos, incluidos origen de fondos, estado pendiente, campos históricos y marcas de tiempo, y elimina su copia en la misma transacción. No acepta datos financieros de reemplazo enviados por el navegador ni sobrescribe un documento que ya exista. Los saldos se recalculan con los listeners habituales, conservando las referencias de las fotografías iniciales.

Si se recalibró la cuenta desde la eliminación de un movimiento bancario, se bloquea su recuperación automática para no alterar una fotografía posterior. Una recalibración de la tarjeta asociada, una tarjeta inexistente o un compromiso fijo eliminado también requieren revisar el registro antes de volver a registrarlo. La copia permanece en la papelera y el error se muestra al intentar recuperar. Los cambios de nombre de cuenta no se consideran recalibración.

Las copias residen en `users/{uid}/papeleraMovimientos` y solo son accesibles desde la API. El SDK cliente no puede leerlas, crearlas, modificarlas ni borrarlas: las reglas actuales ya las deniegan mediante su cierre por defecto. Esta función no necesita publicar reglas o índices nuevos de Firebase.

### Conciliación bancaria

En la Cuenta operativa, **Conciliar con el banco** compara el saldo contable del banco con los movimientos aplicados hasta la fecha elegida, desde el saldo base vigente. No usa el disponible después de reservas. Permite marcar las partidas que aparecen en el estado de cuenta y muestra el saldo revisado, las entradas y salidas sin revisar y la diferencia pendiente de explicar. Si las partidas sin revisar explican la diferencia por importe, se indica como una posibilidad para investigar, sin asumir que estén pendientes en el banco.

La conciliación se completa cuando los saldos coinciden a centavos y todas las partidas están revisadas. La revisión es temporal: se reinicia al salir de la pantalla, recalibrar la cuenta o cambiar de sesión; un importe, fecha o dirección editado requiere revisar nuevamente esa partida. La comparación no modifica ni guarda saldos o movimientos y no requiere publicar recursos de Firebase. Para corregir diferencias, se registran o corrigen los movimientos en sus secciones habituales. No permite comparar fechas anteriores al saldo base vigente.

### Proyección hasta el próximo cobro

En la Cuenta operativa, **Proyección hasta el próximo cobro** parte del saldo actual calculado, antes de restar reservas, y muestra el saldo antes y después del ingreso previsto, el saldo mínimo y un detalle cronológico. Es una estimación: no crea movimientos ni altera el saldo real. Los ingresos recibidos o cancelados no se vuelven a sumar; un importe programado explícito sustituye el estimado de la configuración. También se cargan los ingresos programados del intervalo, mediante una consulta acotada por fecha y una lectura del documento del próximo ciclo.

Se prevén los compromisos bancarios pendientes del mes actual y los meses incluidos hasta el cobro, ajustando vencimientos al último día real del mes. Los vencidos del mes actual se sitúan hoy. Se respeta la regla existente de pagos fijos parciales: su porción bancaria todavía no aplicada se incluye una vez, junto al pendiente bancario; los importes incluidos en una recalibración no se descuentan otra vez. Los compromisos con tarjeta no generan una salida bancaria directa.

Las tarjetas activas se prevén cinco días antes del próximo corte por el saldo proyectado restante, con los cargos registrados hasta esa fecha. Los retiros bancarios pendientes propios se muestran aparte, incluso si la tarjeta ya reconoció el pago; los externos reducen la previsión de deuda sin descontar efectivo bancario. Los retiros ya completados no se duplican aunque el emisor aún no reconozca el pago. No se estiman cargos futuros a tarjetas todavía sin registrar. El campo **Otros gastos previstos** permite añadir una estimación temporal de comida, gas u otros gastos aún no registrados; se sitúa antes del cobro y no se guarda. Las salidas del mismo día se ordenan antes de las entradas para mostrar un escenario conservador. Las fechas reales de contabilización pueden variar.

La proyección se actualiza con los datos y el cambio de día, es independiente del mes seleccionado y se oculta mientras faltan datos o existen errores de carga. No requiere publicar reglas ni índices nuevos de Firebase.

### Comida y gas: quincenas calendario

Los presupuestos variables se agrupan por la fecha real del gasto: Q1 del día 1 al 15 y Q2 del 16 al último día del mes. Por ejemplo, el 30 de octubre pertenece a octubre Q2 y el 13 de noviembre a noviembre Q1, aunque sean fechas de cobro. Los ingresos mantienen sus ciclos de cobro cada 14 días; un tercer cobro no adelanta la quincena de comida o gas.

El consumo mensual, el disponible por quincena, el arrastre y las alertas usan la misma asignación calendario. El selector abre la quincena calendario vigente y muestra su cobertura. No se modifican los movimientos guardados, los saldos bancarios ni las deudas de tarjetas; el historial se reagrupa por sus fechas existentes.

Para calcular las alertas con arrastre, el servidor necesita el historial hasta el mes seleccionado; no se aplica un límite arbitrario de documentos. Los recordatorios de tarjetas conservan su calendario de corte.

### Planes de cuotas

La sección **Planes de cuotas** en Tarjetas permite simular y registrar calendarios del emisor, importar una fotografía de planes ya iniciados y asociar porciones de compras contabilizadas o saldo existente. Los borradores no afectan cálculos oficiales. Principal pendiente, cuotas, coste estimado y cargos contabilizados aparecen separados; las cuotas confirmadas se preparan cinco días antes de vencer sin reservar todo el capital futuro.

Los avances requieren asignaciones explícitas de pagos existentes; confirma también su distribución cuando no se aplique nada a un plan, sin suponer que el remanente pagó deuda ordinaria. El banco conserva su estado independiente. Registra los cargos reales una vez en Movimientos y vincúlalos antes de asignarles pagos. Correcciones, anticipos y liquidación usan datos confirmados del emisor. Si faltan referencias o el principal no concuerda con el saldo oficial, el disponible y la proyección requieren conciliación. [Reglas y contrato de TASK-012](docs/TASK-012-DECISIONS.md).

### Selector de fechas compartido

Los formularios financieros, filtros y planes de cuotas usan el mismo calendario morado: mes/año, Hoy, selección por teclado y entrada manual nativa. Alt + flecha abajo abre el calendario; Escape lo cierra y devuelve el foco. Los límites y campos obligatorios se conservan, y los selectores especializados de mes/período siguen separados. El calendario mantiene fechas locales `YYYY-MM-DD`; los formatos de persistencia y cálculos financieros no cambian.

### Historial de arrastres

El informe **Historial de arrastres** muestra excedentes (+) y déficits (−) generados por quincena, por separado de los arrastres entrantes/salientes reconstruidos por el cálculo vigente. Los sobrantes positivos no se transfieren como crédito. Se usan quincenas presupuestarias de comida/gas, no ciclos de cobro. Límites sin historia verificable aparecen como no disponibles; una estimación con límites actuales debe activarse y se presenta aparte. El historial se recalcula con movimientos actualmente conservados y no certifica una fotografía pasada ni una transferencia persistida independiente. El informe es de solo lectura y permite descargar CSV.

## Organización

```text
src/app/                  Páginas y API de Next.js
src/components/auth/      Acceso y autorización
src/components/admin/     Administración de usuarios
src/components/budget/    Interfaz del presupuesto
src/contexts/             Estado de autenticación
src/hooks/                Suscripciones, operaciones y resúmenes
src/lib/budget/           Tipos, normalización y cálculos financieros
src/lib/firestore/        Rutas por usuario y pruebas de reglas
src/lib/history/          Escrituras auditadas, lectura e imágenes de cambios
src/lib/movement-trash/   Eliminación y restauración transaccional
src/lib/export/           Lectura de movimientos y generación CSV
src/lib/push/             Evaluación y envío de alertas del servidor
scripts/                  Administración y mantenimiento explícito
public/                   Recursos y service worker de notificaciones
firestore.rules           Validación y aislamiento de datos
```

Los documentos financieros residen bajo `users/{uid}/`: `gastos`, `pagosTarjeta`, `pagosFijos`, `compromisosFijos`, `tarjetasCredito`, `categoriasTarjeta`, `ingresos`, `movimientosCuenta`, `metasAhorro`, `historialCambios`, `papeleraMovimientos`, `planesCuotas`, `planesCuotasControl`, `configuracion` y `cuentas`. Los dispositivos y estados de alertas también pertenecen al usuario. El SDK cliente construye las rutas privadas mediante `src/lib/firestore/user-paths.ts`; cuentas, papelera y planes se gestionan mediante API servidor. El control por tarjeta de planes es técnico; las escrituras financieras de planes usan auditoría atómica y sus colecciones siguen denegadas a clientes directos.

Firebase Admin omite las reglas de Firestore; sus rutas deben autenticar y autorizar cada solicitud. La configuración de la cuenta se gestiona desde `/api/account/expense`.

### Separación de responsabilidades

| Área | Implementación |
| --- | --- |
| Tarjetas: cálculo puro | `src/lib/budget/credit-cards/`: tipos, línea de tiempo, cobertura del corte, resumen individual y totales. No depende de React, Firestore ni FCM. |
| Tarjetas: ciclo de React | `src/hooks/useCreditCardSummaries.ts`: reloj financiero y memoización. Mantiene sus exportaciones anteriores por compatibilidad. |
| Cuenta bancaria | `src/lib/budget/expense-account/`: validación y normalización, reservas y solapamiento, ledger y resumen. `expense-account.ts` conserva la API pública. |
| Push: coordinación | `src/lib/push/evaluate-user-alerts.ts`: carga datos, prepara alertas y coordina entrega y confirmación. |
| Push: acceso a datos | `repository.ts`: lecturas de Firestore, normalización y desactivación de instalaciones. |
| Push: cálculos | `card-calculations.ts`, `dates.ts` y `utils.ts`: cálculos y formatos sin acceso a Firestore ni FCM. |
| Push: estado transaccional | `budget-alert-state.ts`, `card-alert-state.ts` y `delivery-state.ts`: deduplicación, reservas de entrega y reintentos. |
| Push: entrega | `payloads.ts` construye los mensajes; `delivery.ts` los envía por lotes mediante FCM. |

Las implementaciones internas importan sus módulos concretos; las fachadas públicas permiten conservar los consumidores existentes. El cálculo del dashboard y el cálculo de recordatorios siguen siendo implementaciones separadas: esta reorganización no unifica ni cambia sus reglas financieras.

## Comprobaciones

### Carga de datos financieros

El dashboard consulta los movimientos manuales y los depósitos desde la fecha del saldo inicial de la cuenta. En ingresos se filtra por **fecha recibida**, para conservar depósitos programados antes de la recalibración pero cobrados después. El ciclo actual y el abierto en el modal se escuchan por ID, incluso cuando están proyectados y todavía no tienen fecha recibida. Si un ingreso aparece en ambas fuentes, se combina por ID para no sumarlo dos veces.

El administrador de depósitos monta su historial completo al abrir el panel y libera sus suscripciones al cerrarlo. La recalibración del servidor consulta únicamente movimientos hasta el día de su fotografía, incluyendo timestamps de ese mismo día, dentro de la transacción existente.

Los filtros son por fechas financieras y no requieren índices compuestos nuevos. No se aplican límites arbitrarios a las listas que calculan dinero: los gastos siguen necesitando historia para el arrastre quincenal y los movimientos de tarjetas para sus saldos. Esta optimización reduce lecturas de ingresos y movimientos manuales antiguos; no convierte todos los historiales en consultas de tamaño constante.

### Validación de fechas

Las reglas validan las fechas de gastos, pagos, configuraciones, ingresos y solicitudes de acceso. Los campos de texto que antes solo comprobaban longitud aceptan `YYYY-MM-DD` o una fecha ISO con hora y zona (`Z` o un desplazamiento como `-04:00`), con hasta nueve decimales opcionales en los segundos. Se comprueban días reales, años bisiestos y rangos de hora, minuto y segundo. Las fechas exclusivamente de calendario siguen usando su validador específico y las marcas nativas de Firestore conservan el tipo `timestamp`.

La comprobación reutiliza la fecha calendario para la parte anterior a `T` y valida el resto con una expresión regular, mediante las operaciones de [String de Firebase Security Rules](https://firebase.google.com/docs/reference/rules/rules.String). Se aplica a las nuevas escrituras y actualizaciones; no convierte ni modifica documentos históricos automáticamente.

### Comandos

| Comando | Función |
| --- | --- |
| `npm run lint` | ESLint sobre el proyecto. |
| `npm run typecheck` | Comprobación completa de tipos, incluidas pruebas (`tsc --noEmit`). |
| `npm test` | Pruebas unitarias y de componentes con Vitest, excluyendo reglas. |
| `npm run test:watch` | Pruebas unitarias en modo observación. |
| `npm run test:rules` | Arranca el emulador, prueba reglas y consistencia transaccional de la cuenta, y lo detiene. |
| `npm run test:all` | Ejecuta pruebas unitarias y de reglas. |
| `npm run test:e2e` | Regresiones Chromium y calendario en Chromium/Firefox/WebKit contra Auth/Firestore emulados con datos sintéticos. |
| `npm run test:uat` | Aceptación local de staging con Playwright. Las escrituras requieren modo explícito y autorización. [Procedimiento](docs/STAGING-AUTOMATED-UAT.md). |
| `npm run test:uat:emulator` | Escenarios UAT financieros con Auth/Firestore demo, sin sesión ni datos de staging. |
| `npm run build` | Compila y comprueba tipos para producción. |
| `npm run start` | Sirve el build de producción. |

Las pruebas de reglas usan `demo-presupuesto` y Firestore en `127.0.0.1:8080`. El emulador también necesita sus puertos auxiliares libres y puede descargar su binario la primera vez. No despliegan reglas ni modifican el proyecto Firebase real.

TASK-002 corrigió los 44 diagnósticos de tipos detectados en cinco archivos de pruebas durante TASK-001. Ejecuta `npm run typecheck` para comprobar también las pruebas; el build de Next no sustituye esa comprobación. Las causas y la validación están documentadas en [ROADMAP.md](ROADMAP.md). La compilación utiliza Google Fonts y requiere acceso de red para descargar Geist/Geist Mono cuando no estén disponibles localmente.

Las pruebas de evaluación push también se ejecutan con `npm run test:rules`: usan Firestore emulado y mensajería simulada, sin enviar notificaciones reales. Cubren deduplicación, dispositivos inválidos, reintentos y ventanas de pago. Los tests y sus fixtures sintéticos se versionan junto con el código; credenciales, logs y resultados generados permanecen fuera de Git.

TASK-005 corrige la selección de datos oficiales de tarjetas para push: excluye compras/pagos pendientes e incluye cargos de pagos fijos con tarjeta. Las regresiones comparan saldos y cobertura con el dominio, sin envío real FCM. Los cálculos siguen separados; su posible unificación pertenece a F-08.

Hay excepciones locales documentadas a `react-hooks/set-state-in-effect` en cargas iniciales y reinicios de datos por sesión. La regla sigue activa donde no existe una excepción local o una configuración previa en `eslint.config.mjs`.

### CI y pruebas de navegador (TASK-009)

[El workflow](.github/workflows/ci.yml) valida pushes y pull requests con Node22/Java21: instalación desde lockfile, checker de reglas, lint, unitarias, emulador de ambas fases de auditoría, build, TypeScript completo después del build y E2E Chromium más calendario en Firefox/WebKit. No tiene credenciales de producción ni pasos de publicación. La ejecución alojada solo puede comprobarse después de subir el workflow; passing local no acredita GitHub Actions ni producción.

Para ejecutar el navegador localmente, con Java21 y los puertos libres:

```bash
npx playwright install chromium firefox webkit
npm run test:e2e
```

El runner fija `demo-presupuesto-e2e`, Auth en `127.0.0.1:9099`, Firestore en `127.0.0.1:8085`, hub4405, logging4505 y Next dev en `127.0.0.1:3100`; no reutiliza servidores existentes. Arranca y detiene los servicios mediante `firebase.e2e.json`, sin importar ni exportar datos. No ejecutarlo junto a build, otro Next del mismo directorio o las suites de reglas: comparten artefactos Next o puertos auxiliares. La primera instalación/build puede necesitar red para navegadores/JAR/fuentes de Google. No requiere copiar credenciales Admin: el runner sustituye configuración Firebase, vacía claves Admin/FCM/cron y activa solo los emuladores. El código rechaza producción, proyectos distintos del demo y endpoints Admin distintos de estos puertos locales. No hay login ni autorización de prueba incorporados en la UI: se usa el popup Google del emulador y el flujo habitual de solicitud/allowedUsers. Las escrituras financieras usan reglas definitivas y helpers reales; los datos iniciales Admin son fixtures sintéticos, sin atribuirles auditoría retrospectiva.

Para ejecutar solo el calendario: `npm run test:e2e -- shared-date-picker.spec.ts` (opcional `--project=chromium`). Se reenvían los argumentos a Playwright manteniendo el bloqueo a emuladores demo. CI instala los tres motores con `--with-deps`. En macOS, Firefox usa datos temporales aislados del perfil personal. WebKit automatizado no acredita Safari real.

Los recorridos comprueban sesión persistente y acceso cruzado, estados pendientes/contabilizados, emisor y banco independientes, externos, reservas/disponible, ahorro, recalibración y papelera/restauración, con documentos/eventos/enlaces verificados. No prueban OAuth Google real, FCM real, Safari ni despliegues productivos. La sesión en varias pestañas tiene una observación emulada pendiente de investigación documentada en ROADMAP; no está acreditada por estos cuatro recorridos. El selector emulado bloquea únicamente sus CDN opcionales de presentación; no simula respuestas de Auth, Firestore o API financiera. Informes/trazas/capturas de fallo quedan en `playwright-report/` y `test-results/`, fuera de Git y del lint de fuentes; CI los conserva siete días en fallos. [Configuración Playwright](playwright.config.ts) y [conexión a Auth emulado](https://firebase.google.com/docs/emulator-suite/connect_auth).

## Despliegue

El repositorio incluye configuración para Vercel. Configura allí las variables de entorno, la URL pública y los dominios autorizados de Firebase antes de desplegar. Las variables públicas requieren un nuevo build para que cambien en el navegador.

`vercel.json` programa `/api/cron/push-evaluate` diariamente a las **12:00 UTC**. La ruta exige `Authorization: Bearer <CRON_SECRET>` y evalúa usuarios activos con concurrencia limitada. El registro push requiere soporte del navegador, permiso del usuario, VAPID y un contexto seguro; su compatibilidad varía según navegador y dispositivo.

El despliegue de Next.js no publica las reglas de Firestore. Después de comprobarlas, su publicación es una operación independiente:

```bash
npm run deploy:rules -- --project PROYECTO_VERIFICADO
```

Verifica primero el proyecto destino y las reglas pendientes de tareas anteriores. No hay `.firebaserc` versionado. Después de validar, solicita aprobación explícita según AGENTS §22 y espera la respuesta antes de publicar únicamente los recursos aprobados. Commit/push no autorizan despliegues Firebase. TASK-001 solo cambia documentación y no requiere publicación.

## Mantenimiento

Los scripts requieren las credenciales Admin de `.env.local` y un UID explícito. Por defecto trabajan en modo simulación:

```bash
node --env-file=.env.local scripts/set-admin-role.mjs UID
node --env-file=.env.local scripts/migrate-budget-to-user.mjs UID
node --env-file=.env.local scripts/repair-legacy-fixed-commitments.mjs UID
```

- `set-admin-role.mjs`: promueve una cuenta previamente autorizada a administrador.
- `migrate-budget-to-user.mjs`: copia datos globales legacy al espacio privado del usuario, conservando IDs y colecciones de origen.
- `repair-legacy-fixed-commitments.mjs`: repara compromisos legacy; admite `--referenced-only` para limitarse a los referenciados por pagos históricos.

`--execute` aplica escrituras. Los dos scripts de datos admiten `--overwrite` para sobrescribir documentos existentes. Revisa la simulación y respalda los datos antes de aplicar cambios; estos scripts no forman parte del arranque normal.

## Problemas de acceso en Safari

Si la pantalla permanece en «Verificando acceso»:

1. Comprueba **Safari → Configuración → Seguridad → Activar JavaScript**. Si está desactivado, la página muestra un aviso específico.
2. Prueba una ventana privada. Si funciona allí, revisa extensiones, bloqueadores y datos guardados del perfil normal.
3. Si eliminas los datos de `localhost` desde **Privacidad → Administrar datos de sitios web**, se cerrará la sesión de ese sitio. Cierra sus pestañas y vuelve a abrirlo.
4. En desarrollo, la consola del navegador muestra pasos con el prefijo `[Acceso ...]`. Los efectos de autenticación se ejecutan en el navegador; los logs de render en la terminal no confirman que se hayan ejecutado allí.

Las consultas de acceso tienen límite de espera y permiten reintentar cuando fallan. Estos límites no conceden acceso sin verificar permisos.

### Política vigente de registro de finalización Git

La política anterior de aprobación separada del registro queda sustituida por instrucción explícita del usuario: cuando autorice commit y push de una implementación validada, esa autorización incluirá su commit documental de finalización, limitado al registro de la misma tarea. Verificar primero el push de implementación, registrar el hash real y publicar ese seguimiento sin otra pregunta; no incluir cambios independientes ni generar cadenas de autorreferencia. Firebase y merge a main mantienen autorizaciones completamente independientes. No se autoriza publicar una implementación antes de la aprobación Git correspondiente.

## Estados independientes de los pagos a tarjeta

El formulario y el historial distinguen **Estado del pago en la tarjeta** (pendiente/contabilizada) y **Estado del retiro bancario** (pendiente/completado), con fecha del retiro cuando está completado. Se pueden editar por separado sobre el mismo movimiento. La tarjeta puede reconocerlo primero o el banco retirarlo primero. La reserva cubre el retiro pendiente sin volver a exigir importes ya debitados; la deuda oficial solo cambia al contabilizar en tarjeta. Los pagos externos nunca consumen fondos de la cuenta configurada.

Los documentos históricos conservan la interpretación anterior sin migración: si faltan los campos bancarios, se infieren del estado de tarjeta y de la fecha original. La recalibración usa la fecha del retiro completado para su fotografía y conserva los identificadores previamente incluidos. Una liquidación posterior se registra con su fecha bancaria real. No se reconstruyen movimientos anteriores al saldo base. Los nuevos campos requieren publicar las reglas validadas mediante aprobación independiente; consultar el estado de publicación en TASKS.

## Auditoría financiera y actualización de aplicación

El cliente compatible guarda cada cambio financiero junto con su evento inmutable y enlace verificable, dentro de la misma transacción. Las categorías y reparaciones bancarias también se auditan. Los documentos anteriores siguen siendo legibles y se editan con el nuevo contrato, sin reconstruir eventos pasados. La eliminación/restauración permanece en la papelera del servidor. No cambia las fórmulas ni los estados independientes de tarjeta y banco.

Las reglas definitivas exigen auditoría; las transitorias permiten actualizar primero los clientes compatibles. La publicación requiere una transición con cierre explícito y autorizaciones separadas. Consulta [el procedimiento](docs/AUDIT-ROLLOUT.md) y el estado real de TASK-007/TASK-PUB-007 en [TASKS.md](TASKS.md); disponer del código o pasar pruebas no implica protección activa en producción. Los operadores Admin con credenciales privilegiadas no están sujetos a las reglas de cliente.

Una pestaña antigua debe recargarse para actualizarse. El cliente nuevo ofrece recarga voluntaria cuando se rechaza un guardado, avisando de cambios de formulario que se perderían; no recarga automáticamente ni intenta una escritura sin auditoría. El worker de mensajería no almacena HTML/JS, pero tampoco actualiza por sí solo el código ya abierto de una pestaña. El reordenamiento normal de categorías intercambia dos posiciones; un empate legacy que requiera más de tres cambios se rechaza íntegramente por los límites de auditoría.

Comprobación adicional de artefactos: `npm run audit:rules:check`. El comando de transición, solo con aprobación específica, es `npm run deploy:rules:transition -- --project <proyecto-verificado>`; la activación definitiva conserva el comando `deploy:rules`, después de verificar producción compatible. `/api/version` devuelve versión del contrato y commit servido sin caché; no prueba por sí solo todos los flujos.

## Pendientes y proyección en la vista de tarjetas

La vista separa **Saldo oficial total**, **Compras pendientes**, **Pagos pendientes en tarjeta** y **Deuda proyectada**. Las tres últimas métricas aparecen también en cada tarjeta aunque sus detalles estén cerrados. Un pago pendiente de reconocimiento por el emisor puede haber salido ya del banco: el estado bancario se controla por separado. Estos importes no representan reservas ni dinero disponible para gastar.

La deuda proyectada usa el cálculo existente por tarjeta; no compensa crédito de otra tarjeta y no baja de cero. El crédito a favor oficial se muestra aparte. Mientras se cargan datos o existe un error, no se presentan cifras parciales como definitivas. El historial ofrece **Contabilizar** para compras y pagos de tarjeta explícitamente pendientes. Confirma únicamente el reconocimiento por el emisor: conserva el retiro bancario y su fecha, el origen de los fondos y los datos más recientes. El botón muestra progreso y bloquea acciones mientras se guarda; ante un rechazo conserva el pendiente y permite reintentar. Se mantiene la edición manual y el contrato de auditoría atómica. Históricos sin estado ya se interpretan como contabilizados y no muestran la acción.
