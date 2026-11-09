# ShopCart

Tienda en línea: los clientes arman un carrito, pagan y siguen su pedido; el personal administra
productos, existencias, cupones y pedidos.

**Fase 1: base de datos SQL Server + API REST.** Cuentas y roles, catálogo con tienda pública, inventario
con kardex, carrito, cupones, checkout con reserva y pago, pedidos con devoluciones, reportes del dashboard y
bitácora de auditoría (RF-01 a RF-09).

**Fase 2: frontend React + TypeScript.** La tienda (catálogo, carrito, cupón, checkout, pago y mis pedidos)
y el panel interno (dashboard con gráficas, pedidos y devoluciones, productos, categorías, inventario y
kardex, cupones, usuarios y bitácora), con tablas paginadas, ordenadas y filtradas en el servidor,
renovación transparente de la sesión y diseño responsive. Todo corre en Docker: no hace falta instalar
Node.js ni SQL Server.

![Panel del administrador](docs/capturas/admin-dashboard-escritorio.png)

**Accesos rápidos:** diagrama entidad-relación ([PDF](database/er/ShopCart.pdf) ·
[SVG](database/er/ShopCart.svg)) · [estados del pedido](#estados-del-pedido) ·
[módulos con capturas](#3-módulos-de-la-aplicación) · [decisiones](#8-decisiones-de-diseño) ·
[limitaciones conocidas](#limitaciones-conocidas-y-mejoras-posibles) · documentación del API en <http://localhost:3000/api/docs> (con el
proyecto encendido).

---

## Índice

1. [Instalación](#1-instalación)
2. [Usuarios y datos de prueba](#2-usuarios-y-datos-de-prueba)
3. [Módulos de la aplicación](#3-módulos-de-la-aplicación)
4. [Pruebas automáticas](#4-pruebas-automáticas)
5. [Apagar, reiniciar y problemas comunes](#5-apagar-reiniciar-y-problemas-comunes)
6. [Arquitectura y librerías](#6-arquitectura-y-librerías)
7. [Modelo de datos](#7-modelo-de-datos)
8. [Decisiones de diseño](#8-decisiones-de-diseño)
9. [API](#9-api)
10. [Flujo de trabajo en el repositorio](#10-flujo-de-trabajo-en-el-repositorio)
11. [Autor](#11-autor)

---

## 1. Instalación

**Requisitos:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto (con 4 GB de RAM
para Docker), [Git](https://git-scm.com/downloads) y una terminal.

```bash
git clone https://github.com/JavierNavas/shopcart.git
cd shopcart
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
docker compose up -d --build
```

Los valores de `.env.example` sirven tal cual para probar. En un servidor real cambie `MSSQL_SA_PASSWORD`,
`DB_APP_PASSWORD` y `JWT_ACCESS_SECRET`, y ponga `COOKIE_SECURE=true`. El archivo `.env` nunca se sube a Git.

`docker compose up` enciende cuatro servicios, en orden:

1. **`db`**: SQL Server 2022.
2. **`db-migrate`**: crea la base `ShopCart` (con datos de demostración) y `ShopCart_Test` (vacía, para las
   pruebas), con todas sus tablas, procedimientos y permisos. Al terminar se apaga; es normal.
3. **`api`**: el servidor, en el puerto 3000.
4. **`web`**: la tienda y el panel en <http://localhost:5173>. nginx sirve el build de React y pasa `/api` al
   servicio `api`, así todo queda en un mismo origen.

La primera vez tarda unos minutos (descarga imágenes). En Mac con chip Apple, SQL Server corre emulado
(active *Use Rosetta* en Docker Desktop). Está listo cuando `docker compose ps` muestra `api` y
`web` como **healthy**.

**Comprobar que funciona:**

- <http://localhost:5173> abre la tienda.
- <http://localhost:3000/api/salud> responde `{"estado":"ok"}`.
- <http://localhost:3000/api/docs> abre la documentación interactiva (Scalar): busque *Autenticación →
  Iniciar sesión*, pulse **Test Request → Send**, copie el `accessToken` y péguelo en *Authentication →
  Bearer Token* para probar el resto. El OpenAPI 3.1 está en <http://localhost:3000/api/openapi.json>
  (se importa en Postman o Insomnia).

---

## 2. Usuarios y datos de prueba

| Rol | Puede | Correo | Contraseña |
|-----|-------|--------|------------|
| Administrador | Todo, incluidos usuarios, catálogo, cupones, reportes y bitácora | admin@shopcart.gt | Admin1234 |
| Operador | Inventario, pedidos y devoluciones | operador@shopcart.gt | Operador1234 |
| Cliente | Comprar y ver solo sus pedidos | cliente1@shopcart.gt | Cliente1234 |
| Cliente | Segundo cliente, para comprobar que uno no ve lo del otro | cliente2@shopcart.gt | Cliente1234 |

También existen `cliente3@shopcart.gt` … `cliente40@shopcart.gt` (contraseña `Cliente1234`). Cuatro
intentos fallidos bloquean la cuenta 1 hora.

**Datos de demostración** (solo en `ShopCart`): 6 categorías, 108 productos con 324 variantes, 240 pedidos
de los últimos 6 meses creados con los mismos procedimientos del API (con pagos, kardex, historial,
cancelaciones y devoluciones), 14 carritos abandonados y estos cupones: `BIENVENIDA10` (10 %, una vez por
cliente), `AHORRA50` (Q50 desde Q300), `ROPA20` (20 % en ropa), `VENCIDO5` (vencido) y `PROXIMAMENTE` (aún
no vigente).

**Tiempos medidos** con esos datos (peor de 5 llamadas, Mac con SQL Server emulado): listados paginados
de pedidos, inventario, catálogo y bitácora entre 17 y 64 ms; reportes del dashboard de 6 meses entre
24 y 48 ms.

---

## 3. Módulos de la aplicación

Entre en <http://localhost:5173>. La tienda es pública hasta el pago. El personal entra con **Entrar** y
llega directo al panel interno, donde cada rol ve en el menú solo sus módulos.

### Tienda (cliente o invitado)

**Catálogo.** Búsqueda por nombre o SKU, filtros por categoría y precio, orden y paginación. Filtros,
orden y página quedan en la URL, así que se pueden compartir o recargar.

<img src="docs/capturas/tienda-catalogo-escritorio.png" alt="Catálogo con filtros" width="720">

**Ficha del producto.** Elige la variante (talla, color), muestra lo disponible y el SKU, y agrega al
carrito.

<img src="docs/capturas/tienda-detalle-escritorio.png" alt="Ficha de producto con variantes" width="720">

**Carrito.** Cambia cantidades, aplica un cupón (`BIENVENIDA10`, `AHORRA50`; `VENCIDO5` muestra el
rechazo) y muestra subtotal, descuento y total. Un invitado también tiene carrito; al iniciar sesión
se fusiona con el suyo.

<img src="docs/capturas/compra-carrito-movil.png" alt="Carrito en un teléfono de 390 px" width="260">

**Pago.** Elige o registra la dirección; **Reservar y pagar** aparta las unidades 15 minutos. El pago es
simulado: se aprueba cualquier tarjeta salvo la que termina en `0000`.

<img src="docs/capturas/compra-pago-escritorio.png" alt="Pantalla de pago" width="720">

**Mis pedidos.** Lista los pedidos del cliente con su estado; el detalle muestra el historial y las
devoluciones, y permite cancelar un pedido pendiente o pagado.

<img src="docs/capturas/cliente-mis-pedidos-escritorio.png" alt="Mis pedidos" width="720">

### Panel interno

**Panel** (administrador). Ventas por día, semana o mes, ventas por categoría, top 10 de productos y
carritos abandonados en el periodo elegido, con **Exportar a Excel**.

<img src="docs/capturas/admin-dashboard-escritorio.png" alt="Panel con gráficas de ventas" width="720">

**Pedidos** (operador y administrador). Filtra por estado y fechas. El detalle avanza el estado según las
transiciones permitidas, cancela o registra una devolución por línea.

<img src="docs/capturas/operador-pedido-detalle-escritorio.png" alt="Detalle de un pedido" width="720">

**Inventario** (operador y administrador). Existencia física, reservada y disponible por variante, y si
el kardex cuadra con ella. Registra entradas y ajustes con motivo y muestra el kardex de cada variante.

<img src="docs/capturas/operador-inventario-escritorio.png" alt="Inventario por variante" width="720">

**Productos y Categorías** (administrador). Alta y edición de productos con sus variantes, precios e
imágenes; un producto con historial se desactiva en lugar de borrarse.

<img src="docs/capturas/admin-productos-escritorio.png" alt="Lista de productos" width="720">

**Cupones** (administrador). Descuento fijo o porcentual, para toda la tienda o una categoría, con
vigencia, límite de usos y estado (programado, vigente, vencido).

<img src="docs/capturas/admin-cupones-escritorio.png" alt="Lista de cupones" width="720">

**Usuarios** (administrador). Crea personal, cambia el rol y desactiva cuentas.

**Bitácora** (administrador). Quién cambió qué y cuándo, con el valor anterior y el nuevo; filtra por
módulo, entidad, usuario, acción y fechas.

<img src="docs/capturas/admin-bitacora-escritorio.png" alt="Bitácora de auditoría" width="720">

Todas las pantallas también funcionan a 390 px; más capturas en [`docs/capturas/`](docs/capturas/).

---

## 4. Pruebas automáticas

```bash
docker compose --profile dev run --build --rm dev npm --prefix backend test
```

Corren 526 pruebas contra `ShopCart_Test`: restricciones de las tablas, cada procedimiento almacenado,
cada endpoint, concurrencia (última unidad, cupones y pagos simultáneos), idempotencia y que un cliente
nunca alcance datos de otro. La primera vez instala dependencias (un par de minutos). También:
`npm --prefix backend run typecheck` y `run lint` con el mismo prefijo.

`scripts/pruebas.sh` corre solo lo afectado por los cambios de la rama; `scripts/pruebas.sh todo` corre
todo (backend, frontend y navegador). Si cambia un archivo crítico (tablas, permisos, sesión, Docker,
dependencias), corre todo.

**Frontend:** `docker compose --profile dev run --rm dev npm --prefix frontend run verificar` corre tipos,
ESLint (que también impide llamar al API desde un componente) y 348 pruebas unitarias con Vitest.

**Navegador:** 454 pruebas de Playwright recorren la tienda y el panel como un usuario real: compra
completa, pago repetido sin cobro doble, dos pestañas con la misma sesión, permisos por URL, filtros que
sobreviven a recargar, estados de carga, vacío y error, y todas las pantallas a 1440, 820 y 390 px. Las
partes de sesión también corren en WebKit (Safari). Usan su propio contenedor (perfil `e2e`) con un API,
una web y una base `ShopCart_E2E` aparte que se recrean con las semillas en cada corrida; no hace falta
instalar navegadores.

---

## 5. Apagar, reiniciar y problemas comunes

```bash
docker compose stop                              # apaga sin borrar datos
docker compose up -d                             # vuelve a encender
RESET_DB=si docker compose run --rm db-migrate   # borra y recrea las bases (también desbloquea cuentas)
docker compose down -v                           # apaga y borra todo, incluidos los datos
```

| Problema | Solución |
|----------|----------|
| `port is already allocated` | Otro programa usa el puerto 3000 o 14333: cambie `API_PORT` o `DB_PORT_HOST` en `.env` |
| `db` se reinicia una y otra vez | Asigne 4 GB a Docker; la contraseña de `sa` necesita 8+ caracteres con mayúscula, minúscula, número y símbolo |
| `db-migrate` o `api` fallan | `docker compose logs db-migrate` o `docker compose logs api` muestran el error exacto |
| `Cannot connect to the Docker daemon` | Abra Docker Desktop y espere a *Engine running* |

Cliente gráfico de base de datos (Azure Data Studio, DBeaver): servidor `localhost`, puerto `14333`,
usuario `sa`, contraseña la de `MSSQL_SA_PASSWORD`, con *trust server certificate*.

---

## 6. Arquitectura y librerías

```
Navegador ──▶ web: nginx + React 19 (frontend/) ──/api──▶ API Node.js 24 + TypeScript + Express 5 (backend/)
                                                             │ solo EXEC de procedimientos almacenados
                                                             ▼
                                                       SQL Server 2022 (database/)
```

Cada módulo (`backend/src/modules/<módulo>/`) separa capas: **ruta** (URL, sesión, rol) → **esquema zod**
(valida la entrada; si falla, 400) → **controlador** (arma la respuesta HTTP) → **servicio** (reglas de la
aplicación) → **repositorio** (una función por procedimiento almacenado, con parámetros tipados).

**Reglas que se cumplen en todo el proyecto:**

- **El servidor no escribe SQL.** Todo pasa por procedimientos `SP_Modulo_Proceso`. El usuario de base
  del API (`shopcart_app`) solo tiene permiso `EXECUTE`: no puede leer ni modificar tablas directamente.
- **La identidad sale del token, nunca del request.** Si un cliente cambia un id en la URL para ver algo
  ajeno, recibe 404 y nada cambia (`tests/api/idor.test.ts` lo prueba en cada recurso de cliente).
- **Errores en un solo lugar.** Los procedimientos lanzan `THROW 50xxx, 'CODIGO|mensaje'` y un único
  manejador lo traduce al estado HTTP. Toda respuesta de error lleva `code`, `message` y el `requestId`
  de la cabecera `X-Request-Id`, con el que se encuentra su línea en `docker compose logs api`.
  Contraseñas, tokens y cookies nunca se registran.
- **Pruebas primero.** Cada funcionalidad empezó como una prueba que fallaba (commit `test(...)`) y luego
  el código que la hace pasar (commit `feat(...)`).

| Librería | Para qué | Por qué esta |
|----------|----------|--------------|
| Express 5 | Servidor HTTP | Estándar en Node; la versión 5 propaga los errores de funciones `async` al manejador central |
| mssql | Conexión a SQL Server | Driver oficial (tedious) con pool y parámetros tipados en `request.input`, sin ORM |
| zod | Validación de entrada | Tipos de TypeScript y validación desde el mismo esquema; también genera el OpenAPI |
| argon2 | Contraseñas | argon2id, el algoritmo recomendado por OWASP |
| jsonwebtoken | Sesión (*access token*) | JWT firmado de 15 minutos; la renovación usa un token opaco guardado como hash |
| helmet · cors · cookie-parser | Seguridad HTTP | Cabeceras seguras, origen permitido configurable y cookie `HttpOnly` de renovación |
| express-rate-limit | Límite de intentos | Frena fuerza bruta en registro, login y renovación (429) |
| pino · pino-http | Registros | Logs JSON rápidos con `requestId` y datos sensibles ocultos |
| @scalar/express-api-reference | Documentación | Página interactiva para probar el API desde el navegador |
| Vitest · Supertest | Pruebas | Pruebas rápidas en TypeScript contra la base y los endpoints reales |
| ESLint · Prettier · TypeScript estricto | Calidad | Errores y estilo detectados antes del commit |

**Frontend** (`frontend/src/`): cada pantalla va en `features/<módulo>/` con capas fijas: **componente**
(solo muestra) → **hook** (TanStack Query: caché, reintentos, invalidación) → **`src/api/<módulo>.ts`**
(una función por endpoint) → **cliente axios** (token, renovación y errores). ESLint rechaza un componente
que importe el API. Filtros, orden y página viven en la URL; el dinero siempre viene de la base, nunca se
calcula en el navegador. El *access token* vive solo en memoria; al recibir 401 se renueva una vez con la
cookie y se repite la petición, también con varias pestañas abiertas. El panel se descarga aparte: quien
solo compra no baja su código.

| Librería (frontend) | Para qué | Por qué esta |
|---------------------|----------|--------------|
| React 19 · Vite · TypeScript estricto | Interfaz y compilación | Lo pide el enunciado; Vite compila en segundos |
| React Router 7 | Rutas y filtros en la URL | Rutas protegidas por rol; lo que no está en el menú tampoco abre por URL |
| TanStack Query | Datos del servidor | Caché, estados de carga y error, y refresco tras cada cambio sin código propio |
| axios | HTTP | Interceptores para el token y una sola renovación a la vez; tiempo límite propio para el pago |
| React Hook Form · zod | Formularios | Validación con los mismos tipos; los errores del API se muestran en su campo |
| shadcn/ui (Base UI) · Tailwind CSS 4 | Componentes y estilos | Accesibles (teclado, lector de pantalla) y con el código en el repositorio |
| Recharts | Gráficas del dashboard | Gráficas en SVG con tabla equivalente para quien no ve la gráfica |
| write-excel-file | Exportar el panel a Excel | Pequeña (una dependencia) y mantenida; se carga solo al exportar |
| Vitest · Testing Library · Playwright | Pruebas | Unitarias de hooks y formularios; Playwright en Chromium y WebKit dentro de Docker |

**Migraciones:** `database/migrate.sh` aplica `database/scripts/` y `database/seeds/` en orden y guarda
en la base qué aplicó (con su hash), así que encender otra vez no repite nada; los procedimientos, vistas
y funciones (`_SP_`, `_VW_`, `_FU_`) se vuelven a aplicar solos si cambian.

---

## 7. Modelo de datos

Modelo normalizado (3FN). Cada tabla tiene llave primaria `IDNombre`, llaves foráneas con índice, valores
únicos, reglas `CHECK` y valores por defecto. Montos en `DECIMAL(18,2)` (nunca `FLOAT`) y fechas en UTC.
Nomenclatura: `SP_Modulo_Proceso`, `VW_`, `FU_`, `PK_`, `FK_`, `UQ_`, `CK_`, `DF_`, `IX_`.

Única excepción a "toda llave foránea tiene índice": las que apuntan a los catálogos fijos `Roles`,
`EstadosPedido` y `TiposMovimiento` (5 en total). Esos catálogos tienen unas diez filas que se cargan con los
scripts y nunca se borran ni cambian de llave, así que el índice no se usaría para validar la FK y solo
sumaría costo a cada inserción en `Kardex` y en el historial de pedidos.

<!-- ER:INICIO (generado por database/er/generar.sh; no editar a mano) -->
**31 tablas, 249 columnas y 54 llaves foráneas**, dibujadas a partir del
catálogo de SQL Server (no a mano) y agrupadas por módulo. Clic en la imagen para abrirla a tamaño real.

[![Modelo entidad-relación completo de ShopCart](database/er/ShopCart.svg)](database/er/ShopCart.svg)

Descargas: [PDF](database/er/ShopCart.pdf) · [SVG](database/er/ShopCart.svg) ·
[fuente Graphviz](database/er/ShopCart.dot).

**Cómo leerlo:** cada recuadro de color es un módulo. En cada tabla, **negrita** = llave primaria,
*cursiva* = llave foránea; `PK` llave primaria · `FK` llave foránea · `UK` valor único · `NULL` acepta nulos
(si no lo dice, es `NOT NULL`) · `DEFAULT` valor por defecto · `único (A, B)` restricción única compuesta.
Cada línea va de la columna FK a la columna que referencia: la pata de gallo marca el lado "muchos",
la línea doble el lado "uno", y la línea punteada indica que la FK es opcional (acepta `NULL`).
Cada línea tiene el color del módulo de la tabla que guarda la FK, para seguirla con la vista; las que
van a `Usuarios` (quién hizo cada operación) son grises y delgadas para no tapar las demás.

#### Por módulo

Cada imagen muestra las tablas del módulo con sus columnas y, en gris, las tablas de otros módulos
con las que se relaciona.

<details><summary><b>Seguridad</b> — Roles, Usuarios, RefreshTokens</summary>

[![Módulo Seguridad](database/er/001_Seguridad.svg)](database/er/001_Seguridad.svg)

</details>

<details><summary><b>Parametros</b> — Parametros</summary>

[![Módulo Parametros](database/er/002_Parametros.svg)](database/er/002_Parametros.svg)

</details>

<details><summary><b>Catalogo</b> — Categorias, Productos, ProductoImagenes, Atributos, AtributoValores, Variantes, VarianteAtributos</summary>

[![Módulo Catalogo](database/er/003_Catalogo.svg)](database/er/003_Catalogo.svg)

</details>

<details><summary><b>Clientes</b> — Direcciones</summary>

[![Módulo Clientes](database/er/004_Clientes.svg)](database/er/004_Clientes.svg)

</details>

<details><summary><b>Cupones</b> — Cupones, CuponUsos</summary>

[![Módulo Cupones](database/er/005_Cupones.svg)](database/er/005_Cupones.svg)

</details>

<details><summary><b>Carrito</b> — Carritos, CarritoDetalle</summary>

[![Módulo Carrito](database/er/006_Carrito.svg)](database/er/006_Carrito.svg)

</details>

<details><summary><b>Pedidos</b> — EstadosPedido, TransicionesPedido, TransicionPedidoRoles, Checkouts, CheckoutDetalle, Pedidos, PedidoDetalle, PedidoHistorialEstados, Pagos, Devoluciones, DevolucionDetalle, ClavesIdempotencia</summary>

[![Módulo Pedidos](database/er/007_Pedidos.svg)](database/er/007_Pedidos.svg)

</details>

<details><summary><b>Inventario</b> — TiposMovimiento, Kardex</summary>

[![Módulo Inventario](database/er/008_Inventario.svg)](database/er/008_Inventario.svg)

</details>

<details><summary><b>Bitacora</b> — Bitacora</summary>

[![Módulo Bitacora](database/er/009_Bitacora.svg)](database/er/009_Bitacora.svg)

</details>

<!-- ER:FIN -->

Reglas que la propia base hace cumplir, aunque alguien se salte el API:

- **Existencias** nunca negativas y lo reservado nunca supera lo físico.
- **`VersionEdicion`** en categorías, productos, variantes y cupones rechaza guardar sobre datos viejos;
  solo avanza con una edición, no con reservas ni ventas.
- **Kardex y bitácora** no se pueden modificar ni borrar, ni siquiera con `sa` (trigger).
- **Un pedido solo cambia de estado por una transición permitida** (`TransicionesPedido`, validada por el
  procedimiento y por un trigger).
- **Un checkout genera como máximo un pedido y un pedido como máximo un pago** (`UNIQUE`): no hay pedidos
  duplicados ni cobros dobles.

### Estados del pedido

```mermaid
stateDiagram-v2
    [*] --> PendientePago
    PendientePago --> Pagado: pago aprobado (sistema)
    PendientePago --> Cancelado: cliente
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

Qué rol puede hacer cada cambio está en `TransicionPedidoRoles` (el administrador puede todo lo del
operador). Al pagar, el pedido se crea en *PendientePago* y pasa a *Pagado* en la misma transacción; un
pago rechazado no crea pedido. Cada cambio guarda quién, cuándo, estado anterior, nuevo y comentario.
*DevueltoParcial* y *Devuelto* solo se alcanzan registrando una devolución.

---

## 8. Decisiones de diseño

Lo que el enunciado deja abierto.

| Tema | Decisión | Por qué |
|------|----------|---------|
| Cancelación | El cliente cancela en *PendientePago* o *Pagado*; operador y administrador también en *EnPreparacion*; desde *Despachado* nadie. Devuelve las unidades al inventario (kardex `CANCELACION`) y libera el uso del cupón. | Se puede cancelar hasta que el paquete sale. |
| Devoluciones | Las registra operador o administrador desde *Entregado* o *DevueltoParcial*, por línea y con motivo, nunca más de lo vendido menos lo ya devuelto (también con dos devoluciones simultáneas). Reintegra el total de la línea (con su parte del descuento), cuadrado al centavo; el envío no se reintegra. Las unidades vuelven al kardex (`DEVOLUCION`). | RF-07: devoluciones parciales reflejadas en inventario y reportes. |
| Pedido completado | Para reportes cuenta como venta todo pedido **pagado en adelante**; no cuentan cancelados ni pendientes, y se resta lo devuelto. | El dinero se cobra al pagar; esperar a la entrega dejaría fuera ventas reales. |
| Periodo de reportes | `desde` y `hasta` son días de Guatemala (UTC−6), ambos incluidos; sin fechas, últimos 30 días. Los días sin ventas aparecen en cero y la semana empieza el lunes. Las ventas por categoría y producto no incluyen el envío. | Cuadra con la hora local del negocio y la gráfica no salta días. |
| Carrito abandonado | Carrito activo con productos y sin actividad hace más de 24 h (parámetro `HorasCarritoAbandonado`), incluidos los de invitados. | El enunciado no fija el plazo; como parámetro se ajusta sin tocar código. |
| Carrito | El invitado se identifica con un token que genera la base (`X-Carrito-Token`); el cliente, por su sesión. Al iniciar sesión se fusionan sin pasar de lo disponible. El precio es el actual; el pedido lo congela. Operador y administrador no tienen carrito. | No hay id de carrito en la URL: nadie ve el carrito de otro. |
| Cupones | Uno por carrito. El de categoría descuenta solo esos productos. El descuento lo calcula la base y nunca supera el subtotal. Cada rechazo tiene su código (`CUPON_VENCIDO`, `CUPON_AGOTADO`…). El uso se cuenta al crear el pedido bloqueando el cupón: con 3 usos y 8 pedidos simultáneos, solo 3 lo obtienen (probado). | RF-05, incluido el límite con concurrencia. |
| Checkout y reserva | Iniciar el pago congela precios, descuento y envío y **reserva la existencia 15 minutos** con un `UPDATE` condicional por variante: con la última unidad y dos clientes a la vez, uno la obtiene y el otro recibe `EXISTENCIA_INSUFICIENTE` (probado). Un checkout activo por cliente. Un proceso libera cada minuto las reservas vencidas. Agregar al carrito no reserva. Volver al carrito conserva la reserva, que cuenta a favor de su dueño; un cambio real del carrito o del cupón la libera. Un cliente acumula como máximo 60 minutos reservados sin pagar en 6 horas (`DEMASIADAS_RESERVAS`). | RF-06 sin sobreventa ni retención indefinida. |
| Pedido atómico | Pagar guarda en **una transacción** pedido (con copia de la dirección), detalle congelado, kardex, uso del cupón, pago, historial y carrito convertido. Si algo falla, no queda nada y la reserva sigue (probado). | "Se guardan juntos o no se guarda nada". |
| Pagos repetidos | Cada pago lleva `Idempotency-Key` (UUID). La misma petición repetida devuelve el mismo pedido con `Idempotent-Replayed: true`; misma clave con otros datos → 422; simultáneas → la segunda espera a la primera. 5 peticiones a la vez crean un solo pedido (probado). Tras un fallo se reintenta con otra clave. | Sin pedidos duplicados ni cobros dobles. |
| Pago simulado | Pasarela simulada en el API; solo se reciben y guardan los últimos 4 dígitos. | El enunciado no pide pasarela real. |
| Envío e IVA | Envío Q35, gratis desde Q250 de subtotal menos descuento (tabla `Parametros`). El descuento se reparte entre líneas y cuadra al centavo. IVA informativo = total − total / 1.12, ya incluido en los precios. | Montos exactos en `DECIMAL(18,2)`, calculados en la base. |
| Parámetros | Plazos, envío, IVA e intentos de login viven en la tabla `Parametros`; hoy se cambian por script SQL (no hay pantalla de edición). | Cambiar una política no exige tocar código. |
| Concurrencia | Las bases usan `READ_COMMITTED_SNAPSHOT` (las lecturas no esperan a las escrituras) y lo que exige exclusión toma su candado explícito. Las inserciones de detalle fijan un plan que valida la FK solo contra su fila padre. Se llegó a esto leyendo grafos de *deadlock*; hay pruebas con 8 compras simultáneas. | Dos clientes pagando a la vez nunca se bloquean. |
| Inventario | La existencia nunca se escribe directo: todo movimiento (incluida la existencia inicial) pasa por el kardex, y `GET /inventario/verificacion` comprueba que cuadren. Los ajustes llevan signo y motivo y no dejan la existencia negativa ni por debajo de lo reservado. | La existencia siempre es la suma del kardex. |
| Catálogo | Solo el administrador modifica catálogo y precios; un producto con historial se desactiva en lugar de borrarse; el SKU no cambia. El precio que ve la tienda es el menor de sus variantes activas. | Separación de funciones y trazabilidad de lo vendido. |
| Imágenes del catálogo | Las semillas usan ilustraciones locales por categoría, servidas por la web bajo `/catalogo/`; el administrador también puede usar URL http(s). | La demo funciona sin internet y cada imagen corresponde a su categoría. |
| Bitácora | Todo cambio en usuarios, catálogo, precios, inventario, cupones y pedidos escribe en la bitácora **en la misma transacción** (quién, cuándo, entidad, valor anterior y nuevo en JSON). El carrito no se registra. | No hay cambio sin registro ni registro sin cambio. |
| Usuarios | Solo un administrador crea usuarios internos, los desactiva o cambia su rol (se cierran sus sesiones). Nunca queda el sistema sin un administrador activo, aunque dos se desactiven a la vez. | Control de acceso con trazabilidad. |
| Edición simultánea | Categorías, productos, variantes y cupones llevan `VersionEdicion`. Guardar exige la versión que se leyó; si otra persona guardó antes, responde 409 `EDICION_DESACTUALIZADA` y el formulario ofrece cargar lo más reciente, sin pisar el cambio ajeno. Una venta o reserva no cuenta como edición. | Dos administradores no se borran el trabajo sin enterarse. |
| Frontend | La interfaz muestra la marca Don Arturo; el proyecto sigue llamándose ShopCart. Tabla propia (`DataTable`) en lugar de una librería: paginar, ordenar y filtrar son del servidor. Cuando una pantalla angosta oculta una columna ordenable, aparece un selector «Ordenar por». El cliente ve el estado de sus devoluciones; las registra el personal, como el API. | La misma regla en todas las tablas. |
| Contraseñas y sesión | argon2id; 8+ caracteres con mayúscula, minúscula y número. *Access token* JWT de 15 min; *refresh token* de 7 días en cookie `HttpOnly; SameSite=Strict` (y `Secure` con HTTPS: `COOKIE_SECURE=true`, el valor por defecto; `.env.example` lo apaga porque en local se entra por http y Safari rechazaría la cookie), guardado solo como hash SHA-256 y rotado en cada uso (reusar uno viejo cierra la cadena). 4 intentos fallidos bloquean 1 hora; el login no revela si el correo existe, aunque el aviso de bloqueo sí (costo aceptado de frenar la fuerza bruta). Si la respuesta de una renovación se pierde (recarga o corte de red), la cookie anterior se acepta 10 segundos (`REFRESH_GRACIA_SEGUNDOS`) mientras su reemplazo no se haya usado. | Prácticas recomendadas por OWASP. |

### Extras opcionales

- **Rate limiting en los endpoints de autenticación** (extra del enunciado): registro, login y renovación
  aceptan 10 peticiones por minuto por IP (`RATE_LIMIT_AUTH_MAX`); después responden 429. Probado en
  `tests/api/auth.test.ts`.
- **Exportación de reportes a Excel** (extra del enunciado): en el Panel, **Exportar a Excel** descarga
  `reporte-ventas-<desde>-a-<hasta>.xlsx` con cuatro hojas (resumen, ventas por periodo con la agrupación
  elegida, ventas por categoría y top 10). Los montos salen del API tal cual y quedan como números con
  formato, listos para sumar o graficar. Probado abriendo el archivo descargado en
  `e2e/dashboard.spec.ts`.

### Limitaciones conocidas y mejoras posibles

- **Movimientos de inventario y devoluciones sin idempotencia.** Si se pierde la respuesta, la pantalla
  pide revisar el kardex o el pedido antes de repetir. Mejora: `Idempotency-Key` como en el pago.
- **Parámetros sin pantalla.** Envío, plazos y topes se cambian por script en la tabla `Parametros`; la
  ventana de 6 horas del tope de reservas está fija en el procedimiento.
- **Access token vigente hasta 15 minutos** tras desactivar a un usuario (sus *refresh tokens* sí se
  revocan al instante). Mejora: lista de revocación o tokens más cortos.

---

## 9. API

Todas las rutas empiezan con `http://localhost:3000/api`. **El detalle de cada endpoint (campos, reglas,
errores y ejemplos para probar) está en <http://localhost:3000/api/docs>.**

| Módulo | Rutas | Quién |
|--------|-------|-------|
| Autenticación | `POST /auth/registro`, `/auth/login`, `/auth/refresh`, `/auth/logout` · `GET /auth/yo` | Público / con sesión |
| Usuarios | `/usuarios` (listar, crear, activar o desactivar, cambiar rol) | Administrador |
| Tienda | `GET /catalogo/categorias`, `/catalogo/productos` (búsqueda, filtros, orden, paginación), `/catalogo/productos/:id` | Público |
| Gestión del catálogo | `/admin/catalogo/categorias`, `/productos`, `/variantes` | Administrador |
| Inventario | `/inventario/existencias`, `/variantes/:id/entradas`, `/ajustes`, `/kardex`, `/verificacion` | Operador y administrador |
| Carrito | `/carrito`, `/carrito/items`, `/carrito/fusionar`, `/carrito/cupon` | Invitado o cliente |
| Cupones | `/admin/cupones` | Administrador |
| Direcciones | `/direcciones` | Cliente |
| Checkout y pago | `POST /checkout`, `GET`/`DELETE /checkout/:id`, `POST /checkout/:id/pagar` (con `Idempotency-Key`) | Cliente |
| Pedidos | `GET /pedidos`, `/pedidos/:id` · `POST /pedidos/:id/estado`, `/pedidos/:id/devoluciones` | Según el rol |
| Reportes | `/admin/reportes/resumen`, `/ventas`, `/ventas-por-categoria`, `/top-productos`, `/carritos-abandonados` | Administrador |
| Bitácora | `GET /admin/bitacora` (filtros por módulo, entidad, usuario, acción y fechas) | Administrador |

**Para probar una compra completa en Scalar:** inicie sesión como `cliente1@shopcart.gt`, agregue un
producto al carrito, registre una dirección, inicie el checkout y pague con cualquier UUID en
`Idempotency-Key`. Si repite el mismo pago, obtiene el mismo pedido con `Idempotent-Replayed: true`.

**Códigos de respuesta:** `400` datos inválidos · `401` sin sesión · `402` pago rechazado · `403` el rol no
tiene permiso · `404` no existe (o no le pertenece) · `409` conflicto · `422` regla de negocio · `423` cuenta
bloqueada · `429` demasiados intentos.

---

## 10. Flujo de trabajo en el repositorio

Git Flow: `main` recibe solo las entregas (tags `fase-1` y `fase-2`), `develop` integra lo terminado, y cada cambio se
hace en una rama `feature/`, `fix/`, `docs/` o `test/` que vuelve a `develop` con `git merge --no-ff`.
Commits pequeños con Conventional Commits en español (`feat(api): …`, `test(bd): …`, `docs: …`).

El diagrama entidad-relación se regenera desde el esquema real con `database/er/generar.sh` (con la base
levantada); una prueba automática falla si la imagen no coincide con la base.

---

## 11. Autor

**Milton Javier Navarro Fuentes** · <navasmilton7@gmail.com>
