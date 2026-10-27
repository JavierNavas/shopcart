# ShopCart

ShopCart es el sistema de una tienda en línea: los clientes arman un carrito, pagan y siguen su pedido;
el personal de la tienda administra productos, existencias, cupones y pedidos.

Este repositorio contiene **el servidor (API) y la base de datos**. Todo corre dentro de Docker, así que
no hace falta instalar Node.js ni SQL Server en tu computadora.

> **Estado actual:** está lista la base de datos completa, las cuentas de usuario (registro, inicio de
> sesión, roles y administración), el catálogo con su tienda pública y el inventario con kardex.
> Carrito, checkout, pedidos y reportes se construyen sobre esta base.

---

## Índice

1. [Qué necesitas](#1-qué-necesitas)
2. [Ponerlo a funcionar (paso a paso)](#2-ponerlo-a-funcionar-paso-a-paso)
3. [Probar que funciona](#3-probar-que-funciona)
4. [Usuarios de prueba](#4-usuarios-de-prueba)
5. [Correr las pruebas automáticas](#5-correr-las-pruebas-automáticas)
6. [Apagar, reiniciar y problemas comunes](#6-apagar-reiniciar-y-problemas-comunes)
7. [Cómo está construido](#7-cómo-está-construido)
8. [Modelo de datos](#8-modelo-de-datos)
9. [Decisiones de diseño](#9-decisiones-de-diseño)
10. [Endpoints disponibles](#10-endpoints-disponibles)
11. [Cómo se trabaja en el repositorio](#11-cómo-se-trabaja-en-el-repositorio)

---

## 1. Qué necesitas

| Herramienta | Para qué | Dónde conseguirla |
|-------------|----------|-------------------|
| **Docker Desktop** | Corre la base de datos y el servidor en "contenedores" (cajas aisladas que traen todo lo necesario). | <https://www.docker.com/products/docker-desktop/> |
| **Git** | Descargar el código. | <https://git-scm.com/downloads> |
| Una terminal | Escribir los comandos. En Mac: *Terminal*. En Windows: *PowerShell* o *Git Bash*. En Linux: la que uses. | Ya viene en tu sistema |

Requisitos de la máquina: **4 GB de RAM libres** (SQL Server pide al menos 2 GB) y unos 3 GB de disco.

Antes de seguir, abre Docker Desktop y espera a que diga que está corriendo (*Engine running*).
Puedes comprobarlo en la terminal:

```bash
docker --version          # debe mostrar una versión, por ejemplo "Docker version 27..."
docker compose version    # debe mostrar "Docker Compose version v2..."
```

---

## 2. Ponerlo a funcionar (paso a paso)

### Paso 1: descargar el código

```bash
git clone https://github.com/JavierNavas/shopcart.git
cd shopcart
```

### Paso 2: crear el archivo de configuración

El proyecto lee sus contraseñas y ajustes de un archivo llamado `.env`. Hay una plantilla lista;
solo hay que copiarla:

```bash
# Mac / Linux / Git Bash
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Para probar en tu computadora **puedes dejar los valores tal como vienen**. Si lo vas a instalar en un
servidor real, cambia las tres claves secretas:

| Variable | Qué es | Regla |
|----------|--------|-------|
| `MSSQL_SA_PASSWORD` | Contraseña del administrador de SQL Server | 8+ caracteres con mayúscula, minúscula, número y símbolo |
| `DB_APP_PASSWORD` | Contraseña del usuario con el que el servidor entra a la base | Misma regla |
| `JWT_ACCESS_SECRET` | Clave con la que se firman las sesiones | 32+ caracteres al azar (por ejemplo `openssl rand -base64 48`) |

El archivo `.env` nunca se sube a Git.

### Paso 3: encender todo

```bash
docker compose up -d --build
```

Qué hace este comando, en orden:

1. **`db`**: enciende SQL Server.
2. **`db-migrate`**: cuando la base está lista, crea las bases `ShopCart` (con datos de ejemplo: 4
   usuarios, 6 categorías, 108 productos y 324 variantes) y
   `ShopCart_Test` (vacía, para las pruebas automáticas), con todas sus tablas, reglas y procedimientos.
   Al terminar se apaga sola; eso es normal.
3. **`api`**: enciende el servidor en el puerto 3000.

La primera vez tarda varios minutos porque descarga las imágenes. En Mac con chip Apple (M1, M2...)
SQL Server corre emulado y es un poco más lento; funciona igual.

Para ver el avance:

```bash
docker compose ps                  # estado de cada servicio
docker compose logs -f db-migrate  # lo que va creando en la base (Ctrl+C para salir)
```

Está listo cuando `docker compose ps` muestra `api` como **healthy**.

---

## 3. Probar que funciona

**La forma más fácil: la documentación interactiva.** Abre <http://localhost:3000/api/docs>. Ahí está
cada endpoint con sus campos, reglas, errores posibles y ejemplos, y puedes probarlo con el botón
**Test Request**:

1. Busca *Autenticación → Iniciar sesión*, pulsa **Test Request** y luego **Send** (el ejemplo ya trae el
   usuario `admin@shopcart.gt`).
2. Copia el `accessToken` de la respuesta.
3. Pégalo en *Authentication → Bearer Token* y prueba cualquier otro endpoint.

El documento OpenAPI 3.1 que usa la página está en <http://localhost:3000/api/openapi.json> (sirve para
importarlo en Postman o Insomnia).

**Desde el navegador o la terminal:** abre <http://localhost:3000/api/salud>. Debes ver:

```json
{"estado":"ok"}
```

La tienda es pública, así que también puedes ver el catálogo directo en el navegador:

- <http://localhost:3000/api/catalogo/categorias>
- <http://localhost:3000/api/catalogo/productos?q=tenis&sort=precio&order=asc>
- <http://localhost:3000/api/catalogo/productos?categoria=1&disponibles=true&pageSize=5>

Ahora inicia sesión con un usuario de prueba desde la terminal:

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"correo":"admin@shopcart.gt","contrasena":"Admin1234"}'
```

La respuesta trae un `accessToken` (el "pase" de la sesión) y los datos del usuario. Con ese token
puedes consultar, por ejemplo, la lista de usuarios:

```bash
curl http://localhost:3000/api/usuarios -H "Authorization: Bearer <pega-aquí-el-accessToken>"
```

En Windows PowerShell usa `curl.exe` en lugar de `curl`. También puedes usar Postman o Insomnia.

---

## 4. Usuarios de prueba

Existen solo en la base `ShopCart` y sirven para probar cada rol.

| Rol | Qué puede hacer | Correo | Contraseña |
|-----|-----------------|--------|------------|
| Administrador | Todo, incluida la administración de usuarios | admin@shopcart.gt | Admin1234 |
| Operador | Gestionar catálogo, existencias y pedidos | operador@shopcart.gt | Operador1234 |
| Cliente | Comprar y ver sus propios pedidos | cliente1@shopcart.gt | Cliente1234 |
| Cliente | (segundo cliente, para comprobar que uno no ve lo del otro) | cliente2@shopcart.gt | Cliente1234 |

Si te equivocas de contraseña 4 veces, la cuenta se bloquea 1 hora (es una medida de seguridad).
Para desbloquearla de inmediato, reinicia la base como se explica en la sección 6.

---

## 5. Correr las pruebas automáticas

```bash
docker compose --profile dev run --rm dev npm --prefix backend test
```

Corren unas 230 pruebas contra la base `ShopCart_Test`. Revisan que las tablas rechacen datos
inválidos, que cada procedimiento almacenado haga lo correcto, que nadie pueda ver datos de otro
usuario y que cada endpoint responda lo esperado. Al final debe decir **Tests ... passed**.

Otros comandos útiles (dentro del mismo contenedor `dev`):

```bash
docker compose --profile dev run --rm dev npm --prefix backend run typecheck   # revisa tipos de TypeScript
docker compose --profile dev run --rm dev npm --prefix backend run lint        # revisa estilo y errores comunes
```

---

## 6. Apagar, reiniciar y problemas comunes

```bash
docker compose stop                                  # apaga sin borrar datos
docker compose up -d                                 # vuelve a encender
RESET_DB=si docker compose run --rm db-migrate       # borra y recrea las bases desde cero
docker compose down -v                               # apaga y borra todo, incluidos los datos
```

| Problema | Causa probable | Solución |
|----------|----------------|----------|
| `port is already allocated` | Otro programa usa el puerto 3000 o 14333 | Cambia `API_PORT` o `DB_PORT_HOST` en `.env` |
| `db` se reinicia una y otra vez | Poca memoria o contraseña de `sa` débil | Dale 4 GB a Docker; revisa la regla de `MSSQL_SA_PASSWORD` |
| `db-migrate` termina con error | Algún script SQL falló | `docker compose logs db-migrate` muestra el mensaje exacto |
| `api` no llega a *healthy* | La base aún no estaba lista o falta una variable en `.env` | `docker compose logs api` |
| `Cannot connect to the Docker daemon` | Docker Desktop no está abierto | Ábrelo y espera a *Engine running* |

Para entrar a la base con un cliente gráfico (Azure Data Studio, DBeaver, DataGrip): servidor
`localhost`, puerto `14333`, usuario `sa`, contraseña la de `MSSQL_SA_PASSWORD`, y marca *trust server
certificate*.

---

## 7. Cómo está construido

```
Cliente (navegador, Postman...)
        │  HTTP + JSON
        ▼
API  Node.js 24 + TypeScript + Express 5          ← backend/
        │  solo EXEC de procedimientos almacenados
        ▼
SQL Server 2022                                    ← database/
```

**Tecnologías:** Node.js 24, TypeScript en modo estricto, Express 5, zod (validación), argon2
(contraseñas), JWT (sesiones), pino (registros), Vitest + Supertest (pruebas), SQL Server 2022 y Docker.

**Cómo viaja una petición** por las capas de cada módulo (`backend/src/modules/<módulo>/`):

| Capa | Archivo | Responsabilidad |
|------|---------|-----------------|
| Ruta | `*.routes.ts` | Define la URL y qué protecciones aplica (sesión, rol, límite de intentos) |
| Validación | `*.schemas.ts` | Revisa que los datos tengan el formato correcto; si no, responde 400 |
| Controlador | `*.controller.ts` | Toma los datos validados y arma la respuesta HTTP |
| Servicio | `*.service.ts` | Reglas de la aplicación (por ejemplo, cifrar la contraseña) |
| Repositorio | `*.repository.ts` | Una función por procedimiento almacenado, con parámetros tipados |

**Reglas que se cumplen en todo el proyecto:**

- **El servidor no escribe SQL.** Toda lectura o escritura pasa por un procedimiento almacenado
  (`SP_Modulo_Proceso`). El usuario de base que usa el servidor (`shopcart_app`) solo tiene permiso de
  ejecutar procedimientos; leer o modificar tablas directamente le está prohibido. Así se evita la
  inyección SQL y las reglas de negocio viven en un solo lugar.
- **La identidad sale del token, nunca de lo que manda el usuario.** Un cliente no puede pedir datos de
  otro cambiando un número en la URL; si lo intenta, recibe 404 (como si no existiera).
- **Errores en un solo lugar.** Los procedimientos lanzan `THROW 50xxx, 'CODIGO|mensaje'` y el
  servidor los traduce al código HTTP correcto. Un único manejador (`src/errors/errorHandler.ts`) arma
  todas las respuestas de error y escribe el registro (ver *Registros y errores* más abajo).
- **Pruebas primero.** Cada funcionalidad se escribió primero como prueba que fallaba (commit
  `test(...)`) y después el código que la hace pasar (commit `feat(...)`).

**Registros y errores.** Cada petición recibe un identificador (`X-Request-Id`; si el cliente manda
uno válido se respeta). Toda respuesta de error tiene la misma forma e incluye ese identificador:

```json
{ "error": { "code": "VALIDACION", "message": "Los datos enviados no son válidos",
             "details": [{ "campo": "query.pageSize", "mensaje": "..." }], "requestId": "86143ea9-..." } }
```

Y en el registro del servidor (`docker compose logs api`) queda una línea JSON con todo lo necesario
para investigar:

```json
{"nivel":"warn","fecha":"2026-10-27T21:07:37.908Z","servicio":"shopcart-api","requestId":"demo-001",
 "metodo":"GET","ruta":"/api/inventario/existencias","usuario":{"idUsuario":5,"rol":"OPERADOR"},
 "ip":"::ffff:192.168.65.1","estado":401,"codigo":"TOKEN_INVALIDO","tipo":"AUTORIZACION",
 "mensaje":"Debe iniciar sesión","duracionMs":4,"msg":"error en la petición"}
```

| Campo | Qué dice |
|-------|----------|
| `nivel` | `warn` si el error es del cliente (4xx), `error` si es del servidor (5xx) |
| `tipo` | `VALIDACION`, `AUTORIZACION`, `NEGOCIO`, `BASE_DE_DATOS` o `INTERNO` |
| `codigo` / `estado` | Código estable del error y estado HTTP |
| `detalles` | En validación, qué campos fallaron (nunca el valor enviado) |
| `sqlNumero` | Número de error de SQL Server cuando falla la base |
| `stack` | Solo en errores 5xx; al cliente nunca se le muestra |

Contraseñas, tokens y cookies nunca se escriben en el registro (se reemplazan por `[OCULTO]`). Para
seguir una petición: `docker compose logs api | grep <requestId>`.

**Estructura de carpetas:**

```
backend/
  src/config/        variables de entorno validadas al arrancar
  src/db/            conexión y execSp, la única puerta hacia la base
  src/middlewares/   validación, autenticación, roles y límite de intentos
  src/http/          esquemas y helpers comunes (id, paginación, montos)
  src/docs/          genera el OpenAPI desde los esquemas y sirve Scalar en /api/docs
  src/modules/       auth/, usuarios/, catalogo/, inventario/, carrito/, cupones/ (luego checkout, pedidos...)
  tests/             pruebas de base de datos (db/) y de endpoints (api/)
database/
  migrate.sh         aplica los scripts en orden y recuerda cuáles ya aplicó
  scripts/           tablas, catálogos fijos, procedimientos, vistas, funciones y permisos
  seeds/             datos de ejemplo (solo para la base ShopCart)
docker-compose.yml   define los servicios db, db-migrate, api y dev
```

**Migraciones:** `migrate.sh` aplica los scripts en orden alfabético y guarda en la base cuáles ya
aplicó, así que encender el proyecto otra vez no repite nada. Los scripts de procedimientos, vistas y
funciones (los que llevan `_SP_`, `_VW_` o `_FU_` en el nombre) se vuelven a aplicar solos cuando
cambia su contenido.

---

## 8. Modelo de datos

31 tablas normalizadas (3FN). Cada tabla tiene llave primaria `IDNombre`, llaves foráneas, valores
únicos, reglas `CHECK` y valores por defecto. Los montos son `DECIMAL(18,2)` y las fechas se guardan en
UTC. Toda llave foránea de una tabla de movimientos tiene su índice.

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

Reglas importantes que la propia base hace cumplir (aunque alguien se salte el servidor):

- **Existencias:** nunca negativas; lo reservado nunca supera lo disponible. `ROWVERSION` detecta si dos
  personas modifican la misma variante a la vez.
- **Kardex y bitácora no se pueden modificar ni borrar**, ni siquiera con el usuario administrador
  de SQL Server: un trigger lo impide.
- **Un pedido solo puede cambiar de estado siguiendo las transiciones permitidas** (tabla
  `TransicionesPedido`, validada con trigger).
- **Un checkout genera como máximo un pedido y un pedido como máximo un pago** (`UNIQUE`), así que no
  hay pedidos duplicados ni cobros dobles.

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

Qué rol puede hacer cada cambio (cliente, operador, administrador o el sistema automáticamente) está
en la tabla `TransicionPedidoRoles`.

---

## 9. Decisiones de diseño

| Tema | Decisión | Por qué |
|------|----------|---------|
| Cancelación de pedidos | El cliente cancela en *PendientePago* o *Pagado*; operador y administrador también en *EnPreparacion*. Desde *Despachado* nadie cancela. Las devoluciones se piden desde *Entregado*. | Igual que la ventana de cancelación de tiendas en línea de la región: se puede cancelar hasta que el paquete sale. |
| Contraseñas | Se guardan con **argon2id** (m=19456, t=2, p=1), nunca en texto. Deben tener 8+ caracteres con mayúscula, minúscula y número. | argon2id es el algoritmo recomendado por OWASP. |
| Bloqueo por intentos | 4 intentos fallidos bloquean la cuenta 1 hora (configurable en la tabla `Parametros`). El login responde igual si el correo no existe o si la contraseña es incorrecta. | Frena a quien intenta adivinar contraseñas sin revelar qué correos existen. |
| Sesión | *Access token* JWT de 15 minutos. *Refresh token* de 7 días en una cookie `HttpOnly; Secure; SameSite=Strict` limitada a `/api/auth`; en la base solo se guarda su huella SHA-256. Cada renovación entrega un token nuevo, y si alguien reusa uno viejo se cierran todas las sesiones de esa cadena. | Un token robado sirve poco tiempo, y el robo se detecta. |
| Pedidos repetidos (idempotencia) | Checkout, pedido y pago reciben una **clave única** (UUID) desde el front. Si llega la misma petición dos veces (doble clic, red lenta), se devuelve el mismo resultado sin duplicar ni cobrar dos veces. Misma clave con contenido distinto → 422. Dos peticiones simultáneas → la segunda espera o recibe 409. | Evita pedidos duplicados y cobros dobles. |
| Reintento tras un fallo | Si un pago falla, esa clave queda con ese resultado; para reintentar se usa una clave nueva. | La misma clave siempre da la misma respuesta. |
| Reserva de existencias | El detalle del checkout activo es la reserva (cantidad y precio congelados) y se refleja en `Variantes.ExistenciaReservada`. | No se duplican datos en otra tabla. |
| Quién gestiona qué | El catálogo (categorías, productos, variantes, precios) solo lo modifica un administrador. El inventario (entradas, ajustes, kardex) lo manejan operadores y administradores. La búsqueda y el detalle de la tienda son públicos. | Separación de funciones, como en una tienda real. |
| Existencia inicial | La existencia nunca se escribe directo: al crear una variante, su existencia inicial entra al kardex como `ENTRADA`. | Así siempre se cumple que la existencia es la suma del kardex. |
| Eliminar o desactivar | Un producto con historial (kardex, pedidos, carritos) se desactiva y deja de verse en la tienda; uno sin historial se borra. Una categoría con productos o cupones no se borra: se desactiva. Se pueden crear productos en una categoría inactiva para prepararlos y publicarlos todos juntos al activarla. El SKU (solo letras sin acento, números, `.`, `-`, `_`) no cambia después de creado. | No se pierde la trazabilidad de lo que ya se vendió o movió. |
| Precio en la tienda | El precio de un producto es el menor de sus variantes activas ("desde Q99.90"); los filtros de rango y el orden usan ese valor. "Disponible" = alguna variante con existencia física menos reservada mayor que cero. | Es lo que el cliente ve en el listado. |
| Ajustes de inventario | Cantidad con signo (+ suma, − resta) y motivo obligatorio. No puede dejar la existencia negativa ni por debajo de lo reservado. Cada movimiento bloquea la fila de la variante, así que dos ajustes simultáneos nunca dejan la existencia en negativo. | Cumple RF-03 incluso con varios operadores a la vez. |
| Carrito | Invitado identificado por un token que genera la base (cabecera `X-Carrito-Token`); el cliente, por su sesión. Al iniciar sesión se fusiona: se suman cantidades sin pasar de lo disponible. Nunca se agrega más de lo disponible (física − reservada). El precio es el actual de la variante; el pedido lo congela. Lo que deja de venderse queda marcado y no suma al total. Operadores y administradores no tienen carrito. | Cumple RF-04 sin poder ver el carrito de otro (no hay id en la URL) y con montos exactos. |
| Cupones | Un cupón por carrito (aplicar otro lo reemplaza). El de categoría descuenta solo esos productos y su mínimo se mide contra ellos. El descuento lo calcula la base y nunca pasa del subtotal, así el total no queda negativo. Cada rechazo tiene su código (`CUPON_VENCIDO`, `CUPON_AGOTADO`, `CUPON_MONTO_MINIMO`...). El uso se cuenta al crear el pedido, bloqueando la fila del cupón: con 3 usos disponibles y 8 pedidos a la vez, solo 3 lo consiguen (probado). Si el pedido se cancela, el uso se devuelve. | Cumple RF-05, incluido el límite con concurrencia. |
| Administración de usuarios | Solo un administrador activo crea usuarios internos, los desactiva o les cambia el rol, y todo queda en la bitácora (sin la contraseña). Desactivar o cambiar el rol cierra las sesiones de ese usuario. Nunca se puede quedar el sistema sin un administrador activo, ni siquiera si dos administradores se desactivan entre sí al mismo tiempo. | Control y trazabilidad de quién hizo qué. |

---

## 10. Endpoints disponibles

Todas las rutas empiezan con `http://localhost:3000/api`.
La lista completa, con campos y ejemplos para probar, está en <http://localhost:3000/api/docs>.

| Método y ruta | Quién | Qué hace |
|---------------|-------|----------|
| `GET /salud` | cualquiera | Comprueba que el servidor está vivo |
| `GET /docs` · `GET /openapi.json` | cualquiera | Documentación interactiva (Scalar) · documento OpenAPI 3.1 |
| `POST /auth/registro` | cualquiera | Crea una cuenta de cliente |
| `POST /auth/login` | cualquiera | Inicia sesión: devuelve el access token y deja la cookie de renovación |
| `POST /auth/refresh` | con cookie | Renueva la sesión (entrega un token nuevo) |
| `POST /auth/logout` | con cookie | Cierra la sesión |
| `GET /auth/yo` | con sesión | Datos del usuario que inició sesión |
| `GET /usuarios` | administrador | Lista con filtros: `busqueda`, `rol`, `activo`, `page`, `pageSize` (máx. 100), `sort` (`correo`, `nombres`, `creadoEn`), `order` (`asc`, `desc`) |
| `GET /usuarios/:id` | administrador | Detalle de un usuario |
| `POST /usuarios` | administrador | Crea un usuario con cualquier rol |
| `PATCH /usuarios/:id/estado` | administrador | Activa o desactiva (`{ "activo": false }`) |
| `PATCH /usuarios/:id/rol` | administrador | Cambia el rol (`{ "rol": "OPERADOR" }`) |

**Tienda (pública)**

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /catalogo/categorias` | Categorías activas |
| `GET /catalogo/productos` | Búsqueda: `q` (nombre, descripción o SKU), `categoria`, `precioMin`, `precioMax`, `disponibles`, `page`, `pageSize`, `sort` (`nombre`, `precio`, `recientes`), `order` |
| `GET /catalogo/productos/:id` | Detalle con variantes, atributos, imágenes y existencia disponible |

**Gestión del catálogo (administrador)**: todas bajo `/admin/catalogo`

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /categorias` · `POST /categorias` | Lista todas (también las inactivas) · crea |
| `PUT /categorias/:id` · `DELETE /categorias/:id` | Modifica o desactiva (`activa: false`) · elimina si no tiene productos ni cupones |
| `GET /productos` · `GET /productos/:id` | Búsqueda y detalle incluyendo inactivos y existencias física y reservada |
| `POST /productos` | Crea un producto con sus variantes en una sola operación |
| `PUT /productos/:id` · `DELETE /productos/:id` | Modifica · elimina (o desactiva si tiene historial; la respuesta dice cuál) |
| `POST /productos/:id/variantes` | Agrega una variante |
| `PUT /variantes/:id` | Cambia precio y estado (`{ "precio": 175, "activa": true }`) |

Ejemplo para crear un producto:

```json
{
  "idCategoria": 1,
  "nombre": "Camisa de lino",
  "descripcion": "Fresca para el calor",
  "imagenes": ["https://ejemplo.com/camisa.jpg"],
  "variantes": [
    { "sku": "LIN-M-BLA", "precio": 199.90, "existenciaInicial": 10, "atributos": { "Talla": "M", "Color": "Blanco" } },
    { "sku": "LIN-L-BLA", "precio": 199.90, "existenciaInicial": 5,  "atributos": { "Talla": "L", "Color": "Blanco" } }
  ]
}
```

**Inventario (operador y administrador)**: todas bajo `/inventario`

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /existencias` | Existencias por variante: `busqueda`, `soloAgotados`, `page`, `pageSize` |
| `POST /variantes/:id/entradas` | Entrada por compra (`{ "cantidad": 10, "motivo": "Factura 123" }`) |
| `POST /variantes/:id/ajustes` | Ajuste con motivo obligatorio (`{ "cantidad": -2, "motivo": "Producto dañado" }`) |
| `GET /variantes/:id/kardex` | Historial de movimientos, del más reciente al más antiguo |
| `GET /verificacion` | Comprueba que cada existencia sea igual a la suma de su kardex (`{ "cuadra": true, "diferencias": [] }`) |

**Carrito (invitado o cliente)**: todas bajo `/carrito`

Con sesión de cliente se usa su carrito. Sin sesión, el primer `POST /carrito/items` devuelve un
`tokenInvitado`; el frontend lo guarda y lo envía en la cabecera `X-Carrito-Token`. Nunca hay un número
de carrito en la URL, así nadie puede ver el carrito de otro.

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /` | Ver el carrito: líneas, `subtotal`, `descuento` y `total` (calculados en la base) |
| `POST /items` | Agregar (`{ "idVariante": 5, "cantidad": 2 }`); si ya estaba, suma |
| `PUT /items/:idVariante` | Cambiar la cantidad (`{ "cantidad": 3 }`) |
| `DELETE /items/:idVariante` · `DELETE /` | Quitar un producto · vaciar |
| `POST /fusionar` | Con sesión de cliente y `X-Carrito-Token`: pasa el carrito de invitado al cliente |
| `POST /cupon` · `DELETE /cupon` | Con sesión de cliente: aplica un cupón (`{ "codigo": "BIENVENIDA10" }`) · lo quita |

**Cupones (administrador)**: todas bajo `/admin/cupones`

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /` | Lista con `q` (código o descripción), `activo`, `page`, `pageSize`; cada cupón trae su `estado` (VIGENTE, PROGRAMADO, VENCIDO, AGOTADO, INACTIVO) |
| `POST /` · `GET /:id` | Crea (porcentaje o monto fijo, vigencia, mínimo, límites, categoría opcional) · detalle |
| `PUT /:id` · `DELETE /:id` | Modifica o desactiva (el código no cambia) · elimina si nunca se usó, si no lo desactiva |

Cupones de ejemplo en la base de demo: `BIENVENIDA10` (10 %, una vez por cliente), `AHORRA50` (Q50 desde
Q300), `ROPA20` (20 % solo en ropa), `VENCIDO5` (ya venció) y `PROXIMAMENTE` (empieza en una semana).
Sirven para ver cada respuesta: el cupón vencido responde `CUPON_VENCIDO` con la fecha en que venció.


Registro, login y renovación permiten `RATE_LIMIT_AUTH_MAX` intentos por minuto desde la misma IP
(10 por defecto); después responden 429.

Códigos de respuesta más comunes: `400` datos inválidos · `401` sin sesión o sesión vencida ·
`403` tu rol no tiene permiso · `404` no existe (o no es tuyo) · `409` conflicto (por ejemplo, correo
ya registrado) · `422` regla de negocio (por ejemplo, último administrador) · `423` cuenta bloqueada ·
`429` demasiados intentos.

---

## 11. Cómo se trabaja en el repositorio

Se usa un flujo de ramas tipo **Git Flow**:

| Rama | Para qué |
|------|----------|
| `main` | Versiones entregadas. Solo recibe merges desde `develop` cuando hay una entrega. |
| `develop` | Integración: aquí se junta todo lo terminado y probado. |
| `feature/<tema>` | Una funcionalidad nueva, por ejemplo `feature/api-autenticacion`. Sale de `develop` y vuelve a `develop`. |
| `fix/<tema>` | Corrección de un error encontrado en `develop`. |
| `docs/<tema>` | Solo documentación. |
| `hotfix/<tema>` | Corrección urgente sobre `main`; se integra a `main` y a `develop`. |

Cada rama se integra con `git merge --no-ff`, así queda un commit de merge que agrupa el trabajo de la
rama. Los mensajes de commit siguen **Conventional Commits** en español: `feat(api): ...`,
`fix(db): ...`, `test: ...`, `docs: ...`, `chore: ...`.

Historial de integración actual de `develop`:

```
feature/db-modelo-relacional     modelo de datos, catálogos, bitácora e idempotencia
feature/api-autenticacion        procedimientos y endpoints de registro, login y renovación
feature/api-control-acceso       autorización por rol
feature/usuarios-administracion  administración de usuarios y datos de ejemplo
docs/readme-inicial              primera versión de este documento
fix/hallazgos-revision           correcciones de la revisión de código
docs/readme-guia-instalacion     esta guía
feature/catalogo-inventario      catálogo, tienda pública, inventario con kardex y catálogo semilla
feature/manejo-errores-logs      errores en un solo lugar, log detallado e identificador de petición
feature/documentacion-api-scalar documentación OpenAPI y Scalar para probar el API
feature/carrito                  carrito de cliente e invitado con fusión al iniciar sesión
chore/lenguajes-github           GitHub cuenta los .sql como T-SQL
feature/cupones                  cupones con rechazos específicos y límite de usos con concurrencia
```
