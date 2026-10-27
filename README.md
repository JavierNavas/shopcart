# ShopCart

Tienda en línea con carrito, checkout, pedidos, inventario con kardex, cupones y panel de administración.
API en Node.js + TypeScript sobre SQL Server; todo el acceso a datos es por stored procedures.

> Estado: modelo de datos completo y módulo de autenticación y usuarios (RF-01). Los demás módulos se
> construyen sobre este modelo.

## Requisitos

- Docker Desktop (o Docker Engine + Compose v2). Nada más: Node y SQL Server corren en contenedores.
- En Mac con Apple Silicon, SQL Server corre emulado (Rosetta); la primera vez tarda un poco más.

## Instalación

```bash
cp .env.example .env          # cambiar las contraseñas y JWT_ACCESS_SECRET
docker compose up -d --build  # db → db-migrate (crea ShopCart y ShopCart_Test) → api
curl http://localhost:3000/api/salud   # {"estado":"ok"}
```

`db-migrate` aplica `database/scripts/*.sql` en orden y las semillas de `database/seeds/` (solo en
`ShopCart`). Es idempotente: una segunda ejecución no vuelve a aplicar nada. Los scripts de objetos
programables (`_SP_`, `_VW_`, `_FU_`) se vuelven a aplicar cuando cambia su contenido.
Para recrear la base desde cero: `RESET_DB=si docker compose run --rm db-migrate`.

## Credenciales de prueba

| Rol | Correo | Contraseña |
|-----|--------|------------|
| Administrador | admin@shopcart.gt | Admin1234 |
| Operador | operador@shopcart.gt | Operador1234 |
| Cliente | cliente1@shopcart.gt | Cliente1234 |
| Cliente | cliente2@shopcart.gt | Cliente1234 |

Solo existen en la base `ShopCart` (datos de demostración). Las contraseñas de la base y del JWT se
toman de `.env`, que no se versiona.

## Tests

```bash
docker compose --profile dev run --rm dev npm --prefix backend test
```

Corren contra la base `ShopCart_Test` (sin semillas) con la misma identidad que usa el API
(`shopcart_app`, solo `EXECUTE`). Cubren esquema, restricciones, triggers, permisos, cada stored
procedure y los endpoints. El proyecto se desarrolló con tests primero: cada funcionalidad tiene un
commit `test(...)` en rojo antes del commit `feat(...)`.

## Arquitectura

```
backend/src/
  config/       variables de entorno validadas con zod
  db/           pool, execSp (única puerta a la BD) y traducción de errores SQL → HTTP
  middlewares/  validate (zod), autenticar (JWT), requireRole, límite de intentos
  modules/<m>/  schemas → repository (1 función por SP) → service → controller → routes
database/
  scripts/      tablas, catálogos fijos, SP, vistas, funciones y permisos
  seeds/        datos de demostración
```

Reglas que se cumplen en todo el código:

- **Cero SQL en el backend**: solo `EXEC` de stored procedures con parámetros tipados. El usuario
  `shopcart_app` tiene `EXECUTE` y `DENY` sobre `SELECT/INSERT/UPDATE/DELETE`.
- **La identidad sale del token**: `IDUsuario` nunca se lee del body, query ni ruta en rutas de cliente.
  Un recurso de otro cliente responde 404.
- Errores de negocio con `THROW 50xxx, 'CODIGO|mensaje'` traducidos a HTTP en un solo lugar.
  Formato de error: `{ "error": { "code", "message", "details" } }`.
- Nomenclatura: `SP_Modulo_Proceso`, `VW_`, `FU_`, PK `IDNombre`, montos `DECIMAL(18,2)`.

## Modelo de datos

31 tablas en 3FN con PK, FK, UNIQUE, CHECK y DEFAULT. Toda FK de tabla transaccional tiene índice.

```mermaid
erDiagram
    Roles ||--o{ Usuarios : tiene
    Usuarios ||--o{ RefreshTokens : posee
    Usuarios ||--o{ Direcciones : registra
    Categorias ||--o{ Productos : agrupa
    Productos ||--o{ ProductoImagenes : muestra
    Productos ||--|{ Variantes : "se vende como"
    Atributos ||--o{ AtributoValores : define
    Variantes ||--o{ VarianteAtributos : describe
    AtributoValores ||--o{ VarianteAtributos : asigna
    Categorias |o--o{ Cupones : limita
    Usuarios |o--o{ Carritos : usa
    Cupones |o--o{ Carritos : aplica
    Carritos ||--o{ CarritoDetalle : contiene
    Variantes ||--o{ CarritoDetalle : en
    Usuarios ||--o{ Checkouts : inicia
    Carritos ||--o{ Checkouts : origina
    Direcciones ||--o{ Checkouts : entrega
    Cupones |o--o{ Checkouts : descuenta
    Checkouts ||--|{ CheckoutDetalle : "congela y reserva"
    Variantes ||--o{ CheckoutDetalle : reserva
    Checkouts ||--o| Pedidos : genera
    Usuarios ||--o{ Pedidos : compra
    EstadosPedido ||--o{ Pedidos : "estado actual"
    EstadosPedido ||--o{ TransicionesPedido : origen
    EstadosPedido ||--o{ TransicionesPedido : destino
    TransicionesPedido ||--|{ TransicionPedidoRoles : "permitida a"
    Roles ||--o{ TransicionPedidoRoles : ejecuta
    Pedidos ||--|{ PedidoDetalle : contiene
    Variantes ||--o{ PedidoDetalle : vendida
    Pedidos ||--|{ PedidoHistorialEstados : registra
    Pedidos ||--o| Pagos : cobra
    Pedidos ||--o{ Devoluciones : recibe
    Devoluciones ||--|{ DevolucionDetalle : contiene
    PedidoDetalle ||--o{ DevolucionDetalle : devuelve
    Cupones ||--o{ CuponUsos : registra
    Pedidos ||--o| CuponUsos : usa
    Usuarios ||--o{ CuponUsos : usa
    Usuarios ||--o{ ClavesIdempotencia : envia
    Checkouts |o--o{ ClavesIdempotencia : resultado
    Pedidos |o--o{ ClavesIdempotencia : resultado
    TiposMovimiento ||--o{ Kardex : clasifica
    Variantes ||--o{ Kardex : mueve
    Pedidos |o--o{ Kardex : origina
    Devoluciones |o--o{ Kardex : origina
    Usuarios |o--o{ Kardex : registra
    Usuarios |o--o{ Bitacora : registra
```

Restricciones destacadas:

- `Variantes`: `Existencia >= 0`, `ExistenciaReservada BETWEEN 0 AND Existencia`, `ROWVERSION` para
  concurrencia optimista.
- `Kardex` y `Bitacora` son inmutables (trigger que rechaza UPDATE/DELETE, incluso para `sa`).
- Los cambios de estado del pedido solo pueden seguir la tabla `TransicionesPedido` (trigger).
- `Pedidos.IDCheckout` y `Pagos.IDPedido` son únicos: un checkout no genera dos pedidos ni un pedido
  dos cobros.

### Estados del pedido

```mermaid
stateDiagram-v2
    [*] --> PendientePago
    PendientePago --> Pagado: pago aprobado (sistema)
    PendientePago --> Cancelado: pago rechazado / cliente
    Pagado --> EnPreparacion: operador
    Pagado --> Cancelado: cliente u operador
    EnPreparacion --> Despachado: operador
    EnPreparacion --> Cancelado: operador
    Despachado --> Entregado: operador
    Entregado --> DevueltoParcial: devolución parcial
    Entregado --> Devuelto: devolución total
    DevueltoParcial --> Devuelto: se completa la devolución
    Cancelado --> [*]
    Devuelto --> [*]
```

Quién puede hacer cada transición está en `TransicionPedidoRoles` (cliente, operador, administrador o
automática del sistema).

## Decisiones de diseño

| Tema | Decisión |
|------|----------|
| Ciclo del pedido y cancelación | El cliente cancela en *PendientePago* o *Pagado*; operador y administrador también en *EnPreparacion*; desde *Despachado* nadie cancela. Devoluciones desde *Entregado*. |
| Contraseñas | argon2id (m=19456, t=2, p=1). Mínimo 8 caracteres con mayúscula, minúscula y número. 4 intentos fallidos bloquean la cuenta 1 hora (parámetros `MaxIntentosLogin`, `MinutosBloqueoLogin`). El login responde igual si el correo no existe o la contraseña es incorrecta. |
| Sesión | Access token JWT HS256 de 15 min (en memoria del front). Refresh token opaco de 7 días en cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`; en la BD solo se guarda su SHA-256. Cada refresh rota el token; reusar uno ya rotado revoca toda la familia. |
| Idempotencia | Checkout, pedido y pago reciben una clave UUID del front. `ClavesIdempotencia` es única por (usuario, operación, clave) y guarda el hash del contenido: misma clave y mismo contenido → mismo resultado sin duplicar ni cobrar dos veces; misma clave con contenido distinto → 422; dos peticiones simultáneas → la segunda espera o recibe 409. |
| Reintento tras fallo | Un resultado fallido es definitivo para esa clave; un nuevo intento usa clave nueva. |
| Reserva de existencias | No hay tabla de reservas: el detalle del checkout activo es la reserva (cantidad y precio congelados) y se refleja en `Variantes.ExistenciaReservada`. |
| Usuarios | Solo un administrador activo crea usuarios internos, los desactiva o cambia su rol; todo queda en bitácora (sin el hash). Desactivar o cambiar el rol revoca las sesiones. No se puede dejar el sistema sin administrador activo, ni siquiera con dos administradores desactivándose entre sí al mismo tiempo. |

## API disponible

| Método y ruta | Acceso | Descripción |
|---------------|--------|-------------|
| `POST /api/auth/registro` | público | Registro de cliente |
| `POST /api/auth/login` | público | Devuelve access token y cookie de refresh |
| `POST /api/auth/refresh` | cookie | Rota el refresh token |
| `POST /api/auth/logout` | cookie | Revoca la sesión |
| `GET /api/auth/yo` | autenticado | Perfil del usuario del token |
| `GET /api/usuarios` | ADMIN | Listado con `busqueda, rol, activo, page, pageSize, sort, order` |
| `GET /api/usuarios/:id` | ADMIN | Detalle |
| `POST /api/usuarios` | ADMIN | Crea operador, administrador o cliente |
| `PATCH /api/usuarios/:id/estado` | ADMIN | Activa o desactiva |
| `PATCH /api/usuarios/:id/rol` | ADMIN | Cambia el rol |

Registro, login y refresh tienen límite de intentos por IP (`RATE_LIMIT_AUTH_MAX` por minuto → 429).
