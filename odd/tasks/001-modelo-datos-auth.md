# Modelo de datos, autenticación y usuarios (RF-01)

**Objetivo:** Crear el esquema completo de SQL Server con sus reglas, la autenticación con JWT y refresh token rotativo, el control por rol y la administración de usuarios.

**Integración:** `47b1134` (Merge feature/db-modelo-relacional: modelo de datos, catálogos, bitácora e idempotencia), `5597f1a` (Merge feature/api-autenticacion: SP y endpoints de registro, login y refresh), `e68e337` (Merge feature/api-control-acceso: autorización por rol), `995515c` (Merge feature/usuarios-administracion: administración de usuarios y semillas), `d226304` (Merge fix/hallazgos-revision: correcciones de code review)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: **FR-001**: El sistema MUST permitir el registro público solo de cuentas con rol Cliente, con correo único (sin distinguir mayúsculas) y contraseña de al menos 8 caracteres que contenga al menos una mayúscula, una minúscula y un número; si no cumple, el mensaje indica qué regla falta.
- **S2**: **FR-002**: Las contraseñas MUST guardarse solo como hash seguro con sal (argon2id); nunca en texto legible ni recuperable.
- **S3**: **FR-003**: El inicio de sesión MUST emitir un acceso de 15 minutos que identifica al usuario y su rol, y una credencial de renovación de 7 días.
- **S4**: **FR-004**: La credencial de renovación MUST guardarse solo como hash, pertenecer a una cadena ("familia"), ser de un solo uso y rotarse en cada renovación.
- **S5**: **FR-005**: Presentar una credencial de renovación ya usada o revocada MUST invalidar toda su familia.
- **S6**: **FR-006**: El cierre de sesión MUST invalidar la credencial de renovación vigente.
- **S7**: **FR-007**: Los mensajes de error de inicio de sesión MUST ser genéricos y no revelar si el correo existe.
- **S8**: **FR-008**: Los intentos de autenticación (registro, inicio de sesión, renovación) MUST limitarse por origen y responder 429 al excederse.
- **S9**: **FR-008a**: Tras 4 intentos fallidos consecutivos de inicio de sesión, la cuenta MUST bloquearse 1 hora (aunque luego llegue la contraseña correcta); un inicio de sesión exitoso reinicia el contador. El bloqueo y su fin se guardan en la base de datos.
- **S10**: **FR-009**: El sistema MUST manejar exactamente tres roles: Cliente, Operador y Administrador.
- **S11**: **FR-010**: Operador MUST poder gestionar pedidos e inventario; Administrador MUST poder además gestionar catálogo, precios, cupones, usuarios y reportes; Cliente solo su carrito, pedidos y direcciones.
- **S12**: **FR-011**: La identidad del cliente MUST tomarse exclusivamente de su sesión; cualquier identificador de usuario enviado en la petición se ignora.
- **S13**: **FR-012**: Toda consulta o modificación de carrito, pedido o dirección de un cliente MUST filtrarse por el usuario de la sesión dentro de la base de datos; un recurso de otro cliente responde 404.
- **S14**: **FR-013**: Acceso ausente, inválido o expirado MUST responder 401; rol sin permiso MUST responder 403.
- **S15**: **FR-014**: Solo el Administrador MUST poder crear cuentas de Operador o Administrador.
- **S16**: **FR-015**: El Administrador MUST poder desactivar y reactivar usuarios sin borrarlos; un usuario desactivado no puede iniciar sesión ni renovar, y sus credenciales de renovación se invalidan al desactivarlo.
- **S17**: **FR-016**: El sistema MUST impedir desactivar al último Administrador activo.
- **S18**: **FR-017**: Crear usuarios internos, cambiar rol, desactivar y reactivar MUST registrarse en la bitácora.
- **S19**: **FR-018**: Las operaciones que crean una transacción de dinero (iniciar checkout y pagar/crear pedido) MUST exigir una clave de idempotencia generada por el cliente (UUID).
- **S20**: **FR-019**: La clave MUST ser única por usuario y por operación: la misma clave de dos clientes distintos son transacciones independientes.
- **S21**: **FR-020**: El sistema MUST guardar junto a la clave una huella (hash) del contenido relevante de la petición, el estado (completada / fallida; "en proceso" es la transacción aún abierta, ver research R-01), la referencia al resultado (pedido o checkout) y las fechas de creación y expiración.
- **S22**: **FR-021**: Una petición repetida con la misma clave y la misma huella MUST devolver el resultado original sin crear pedido, pago, movimiento de inventario ni uso de cupón adicional.
- **S23**: **FR-022**: Una petición con una clave ya usada y una huella distinta MUST rechazarse con 422 (`IDEMPOTENCIA_CONTENIDO_DISTINTO`).
- **S24**: **FR-023**: Si dos peticiones con la misma clave llegan a la vez, la base de datos MUST garantizar por restricción de unicidad que solo una se registra; la otra MUST recuperar el resultado existente (o responder 409 `IDEMPOTENCIA_EN_PROCESO` si aún no hay resultado), nunca un error genérico.
- **S25**: **FR-024**: El registro de la clave y la creación del pedido/pago MUST quedar en la misma transacción atómica: o se guardan juntos, o no se guarda nada.
- **S26**: **FR-025**: El modelo MUST cubrir las entidades de todos los módulos (seguridad, direcciones, catálogo, inventario, carrito, cupones, checkout, pedidos, pagos, devoluciones, idempotencia, bitácora y parámetros), normalizado, con llaves primarias, foráneas, UNIQUE, NOT NULL, CHECK y valores por defecto donde aplique.
- **S27**: **FR-026**: Montos MUST guardarse con precisión decimal fija de 2 decimales, porcentajes con 2 decimales y cantidades como enteros; prohibido punto flotante.
- **S28**: **FR-027**: La base de datos MUST impedir por sí misma: existencia física negativa, reservada negativa o mayor que la física, precio ≤ 0, cantidades de carrito/pedido ≤ 0, totales < 0, SKU o código de cupón duplicados, y tipos de cupón distintos de porcentaje o monto fijo.
- **S29**: **FR-028**: Los catálogos fijos MUST cargarse con los scripts: roles; estados de pedido; transiciones permitidas entre estados con el rol que puede ejecutarlas; tipos de movimiento de inventario; parámetros (minutos de reserva = 15, horas para carrito abandonado = 24, IVA = 12 %, costo de envío).
- **S30**: **FR-029**: Las transiciones de estado de pedido MUST estar definidas en datos, de forma que una transición no listada sea imposible de registrar.
- **S31**: **FR-029a**: El catálogo de transiciones MUST cargar: `PendientePago→Pagado` (sistema), `PendientePago→Cancelado` (sistema por pago rechazado, Cliente), `Pagado→EnPreparacion` (Operador, Administrador), `Pagado→Cancelado` (Cliente, Operador, Administrador), `EnPreparacion→Despachado` (Operador, Administrador), `EnPreparacion→Cancelado` (Operador, Administrador), `Despachado→Entregado` (Operador, Administrador), `Entregado→DevueltoParcial` / `Entregado→Devuelto` / `DevueltoParcial→Devuelto` (Operador, Administrador). Una segunda devolución parcial no cambia el estado.
- **S32**: **FR-030**: El pedido y su detalle MUST guardar una copia congelada de precio, descuento, SKU, nombre del producto y dirección al momento de la compra.
- **S33**: **FR-031**: La bitácora MUST registrar módulo, entidad, identificador, acción, valor anterior, valor nuevo, usuario y fecha/hora, y MUST ser inmutable: ningún usuario puede modificarla ni borrarla (bloqueo en la base de datos y permiso denegado).
- **S34**: **FR-032**: Todas las fechas MUST guardarse en UTC con precisión de milisegundos.
- **S35**: **FR-033**: El usuario con el que se conecta la aplicación MUST tener únicamente permiso de ejecutar procedimientos; sin lectura ni escritura directa sobre tablas.
- **S36**: **FR-034**: Los objetos MUST seguir el estándar de nomenclatura de la empresa (`SP_Modulo_Proceso`, `VW_`, `FU_`, PK `IDNombre`) y las convenciones de constraints e índices documentadas.
- **S37**: **FR-035**: Los scripts MUST estar numerados, versionados y ser re-ejecutables; la creación de la base, los objetos y los catálogos MUST reproducirse igual en cualquier máquina limpia.
- **S38**: **FR-036**: El modelo MUST incluir índices para las búsquedas y filtros previstos (correo, SKU, código de cupón, pedidos por cliente/estado/fecha, kardex por variante/fecha, bitácora por módulo/fecha, claves de idempotencia por usuario) y para todas las llaves foráneas consultadas.
- **S39**: **FR-037**: Nada con historial (usuarios, productos, variantes, categorías, cupones, direcciones) MUST borrarse físicamente; se desactiva.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S37 | directo | hecho | `98bc3c1` → `951e52b` |
| T2 | S26, S27, S28, S29, S30, S31, S32, S33, S34, S35, S36, S38, S39 | TDD | hecho | `1c59fa0` → `ab5163d` |
| T3 | S19, S20, S21, S22, S23, S24, S25 | TDD | hecho | `4a4f01d` → `89cbb0a` |
| T4 | S1, S2, S3, S4, S5, S6, S7, S9 | TDD | hecho | `5bd37f5` → `f4d1c38` |
| T5 | S8, S14 | TDD | hecho | `3524ebb` → `516b34f` |
| T6 | S1, S3, S4, S5, S6, S7, S8 | TDD | hecho | `afa59f6` → `1b8df6d` |
| T7 | S10, S11, S12, S14 | TDD | hecho | `1471fa0` → `f0ca793` |
| T8 | S15, S16, S17, S18 | TDD | hecho | `1f100a8` → `ad2e406` → `d375aec` |
| T9 | S8, S13 | directo | hecho | `961e13c` |
| T10 | S9, S7 | TDD | hecho | `bd57cf9` → `7294b9e` |

**Riesgo:** alto: autenticación, sesión, permisos de SQL e idempotencia del dinero.

## Bitácora

- L1 · T2 · RED por orden de commits: `1c59fa0` (test(db): esquema, integridad, catálogos, bitácora y permisos) precede a `ab5163d` (feat(db): modelo relacional con constraints, catálogos, bitácora inmutable y permisos). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T3 · RED por orden de commits: `4a4f01d` (test(db): restricciones de claves de idempotencia) precede a `89cbb0a` (feat(db): claves de idempotencia únicas por usuario y operación). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · T4 · RED por orden de commits: `5bd37f5` (test(db): stored procedures de autenticación) precede a `f4d1c38` (feat(db): stored procedures de autenticación con bloqueo y rotación de refresh token). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L4 · T5 · RED por orden de commits: `3524ebb` (test(api): infraestructura del API) precede a `516b34f` (feat(api): scaffold con validación, errores centralizados y seguridad HTTP). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L5 · T6 · RED por orden de commits: `afa59f6` (test(api): endpoints de autenticación) precede a `1b8df6d` (feat(api): registro, login, refresh rotativo y logout). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L6 · T7 · RED por orden de commits: `1471fa0` (test(api): control de acceso por rol) precede a `f0ca793` (feat(api): autorización por rol). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L7 · T8 · RED por orden de commits: `1f100a8` (test: administración y desactivación de usuarios) precede a `ad2e406` (feat: administración de usuarios con bitácora y protección del último administrador). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L8 · T8 · RED por orden de commits: `1f100a8` (test: administración y desactivación de usuarios) precede a `d375aec` (feat(db): usuarios semilla de prueba). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L9 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/esquema` 10, `tests/db/integridad` 32, `tests/db/catalogos` 5, `tests/db/bitacora` 4, `tests/db/permisos` 8, `tests/db/idempotencia-esquema` 8, `tests/db/auth.sp` 18, `tests/db/usuarios.sp` 18, `tests/api/infra` 14, `tests/api/auth` 20, `tests/api/acceso` 8, `tests/api/usuarios` 12, `tests/setup` 1 (158 pruebas de este módulo); suite completa 382/382 en verde.
- L10 · Tamaño: `ab5163d` (923 líneas), `1b8df6d` (416 líneas), `ad2e406` (541 líneas) superan la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.
- L11 · T10 · Revisión de riesgos (2026-10-29): con logins simultáneos, la base detectaba el bloqueo al registrar la contraseña correcta y respondía 423 sin `bloqueadoHasta`, distinto del 423 de un intento fallido; la diferencia revelaba cuál contraseña era la correcta.
- L12 · T10 · RED observado: `tests/api/auth-bloqueo.test.ts` falló con `expected undefined to deeply equal Any<String>` (la respuesta no traía `details`).
- L13 · T10 · GREEN observado: `auth-bloqueo` 1, `tests/api/auth` 20 y `tests/db/auth.sp` 18 en verde (39/39); lint y typecheck sin errores.

**Siguiente paso:** ninguno.
