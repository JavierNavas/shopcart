# ShopCart

Tienda en línea: los clientes arman un carrito, pagan y siguen su pedido; el personal administra
productos, existencias, cupones y pedidos.

**Fase 1 (entregada): base de datos SQL Server + API REST.** Incluye cuentas y roles, catálogo con tienda
pública, inventario con kardex, carrito, cupones, checkout con reserva y pago, pedidos con devoluciones,
reportes del dashboard y bitácora de auditoría (RF-01 a RF-09). Todo corre en Docker: no hace falta
instalar Node.js ni SQL Server.

**Accesos rápidos:** diagrama entidad-relación ([PDF](database/er/ShopCart.pdf) ·
[SVG](database/er/ShopCart.svg)) · [estados del pedido](#estados-del-pedido) ·
[decisiones](#7-decisiones-de-diseño) · documentación del API en <http://localhost:3000/api/docs> (con el
proyecto encendido).

---

## Índice

1. [Instalación](#1-instalación)
2. [Usuarios y datos de prueba](#2-usuarios-y-datos-de-prueba)
3. [Pruebas automáticas](#3-pruebas-automáticas)
4. [Apagar, reiniciar y problemas comunes](#4-apagar-reiniciar-y-problemas-comunes)
5. [Arquitectura y librerías](#5-arquitectura-y-librerías)
6. [Modelo de datos](#6-modelo-de-datos)
7. [Decisiones de diseño](#7-decisiones-de-diseño)
8. [API](#8-api)
9. [Flujo de trabajo en el repositorio](#9-flujo-de-trabajo-en-el-repositorio)
10. [Autor](#10-autor)

---

## 1. Instalación

**Requisitos:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto (con 4 GB de RAM
para Docker), [Git](https://git-scm.com/downloads) y una terminal. Nada más.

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

**Pago simulado:** se aprueba cualquier tarjeta salvo la que termina en `0000`, que se rechaza.

**Tiempos medidos** con esos datos (peor de 5 llamadas, Mac con SQL Server emulado): listados paginados
de pedidos, inventario, catálogo y bitácora entre 17 y 64 ms; reportes del dashboard de 6 meses entre
24 y 48 ms. Todo muy por debajo de 1 segundo.

---

## 3. Pruebas automáticas

```bash
docker compose --profile dev run --build --rm dev npm --prefix backend test
```

Corren 421 pruebas contra `ShopCart_Test`: restricciones de las tablas, cada procedimiento almacenado,
cada endpoint, concurrencia (última unidad, cupones y pagos simultáneos), idempotencia y que un cliente
nunca alcance datos de otro. La primera vez instala dependencias (un par de minutos). Al final debe decir
**Tests … passed**. También: `npm --prefix backend run typecheck` y `run lint` con el mismo prefijo.

Para no correr todo en cada cambio, `scripts/pruebas.sh` elige las pruebas según el diff contra `develop`:

| Comando | Qué corre |
|---------|-----------|
| `scripts/pruebas.sh` | Solo lo afectado por los cambios de la rama |
| `scripts/pruebas.sh modulo carrito` | Un módulo y los que dependen de él |
| `scripts/pruebas.sh todo` | Todo; se usa antes de pasar a `main`, antes de etiquetar y en un clon limpio |
| `scripts/pruebas.sh plan <archivos>` | Muestra qué correría, sin correr nada |

Si cambia un archivo crítico (tablas, permisos, sesión, Docker, dependencias) o uno sin regla, corre todo.

Las pruebas en navegador usan Playwright en su propio contenedor (perfil `e2e`), con un API, una web y una base
`ShopCart_E2E` aparte que se recrean con las semillas en cada corrida. No hace falta instalar navegadores.

---

## 4. Apagar, reiniciar y problemas comunes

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

## 5. Arquitectura y librerías

```
Cliente (navegador, Postman…) ──HTTP/JSON──▶ API Node.js 24 + TypeScript + Express 5 (backend/)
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

**Migraciones:** `database/migrate.sh` aplica `database/scripts/` y `database/seeds/` en orden y guarda
en la base qué aplicó (con su hash), así que encender otra vez no repite nada; los procedimientos, vistas
y funciones (`_SP_`, `_VW_`, `_FU_`) se vuelven a aplicar solos si cambian.

---

## 6. Modelo de datos

Modelo normalizado (3FN). Cada tabla tiene llave primaria `IDNombre`, llaves foráneas con índice, valores
únicos, reglas `CHECK` y valores por defecto. Montos en `DECIMAL(18,2)` (nunca `FLOAT`) y fechas en UTC.
Nomenclatura: `SP_Modulo_Proceso`, `VW_`, `FU_`, `PK_`, `FK_`, `UQ_`, `CK_`, `DF_`, `IX_`.

Única excepción a "toda llave foránea tiene índice": las que apuntan a los catálogos fijos `Roles`,
`EstadosPedido` y `TiposMovimiento` (5 en total). Esos catálogos tienen unas diez filas que se cargan con los
scripts y nunca se borran ni cambian de llave, así que el índice no se usaría para validar la FK y solo
sumaría costo a cada inserción en `Kardex` y en el historial de pedidos. La prueba del esquema aplica la
misma regla.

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

## 7. Decisiones de diseño

Posturas tomadas donde el enunciado deja la decisión abierta.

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
| Contraseñas y sesión | argon2id; 8+ caracteres con mayúscula, minúscula y número. *Access token* JWT de 15 min; *refresh token* de 7 días en cookie `HttpOnly; SameSite=Strict` (y `Secure` con HTTPS: `COOKIE_SECURE=true`, el valor por defecto; `.env.example` lo apaga porque en local se entra por http y Safari rechazaría la cookie), guardado solo como hash SHA-256 y rotado en cada uso (reusar uno viejo cierra la cadena). 4 intentos fallidos bloquean 1 hora y el login no revela si el correo existe (todo bloqueo responde igual, también con intentos simultáneos); el bloqueo en sí sí indica que la cuenta existe, costo aceptado de frenar la fuerza bruta. El frontend hace una sola renovación a la vez, también entre pestañas. Si la respuesta se pierde (recarga o corte de red), la cookie anterior se acepta 10 segundos (`REFRESH_GRACIA_SEGUNDOS`), solo si su reemplazo nunca se usó; pasado ese tiempo, o con el reemplazo usado, es reuso. | Prácticas recomendadas por OWASP. |

---

## 8. API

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
La guía completa, paso a paso, está en la portada de <http://localhost:3000/api/docs>.

**Códigos de respuesta:** `400` datos inválidos · `401` sin sesión · `402` pago rechazado · `403` el rol no
tiene permiso · `404` no existe (o no le pertenece) · `409` conflicto · `422` regla de negocio · `423` cuenta
bloqueada · `429` demasiados intentos.

---

## 9. Flujo de trabajo en el repositorio

Git Flow: `main` recibe solo las entregas (tag `fase-1`), `develop` integra lo terminado, y cada cambio se
hace en una rama `feature/`, `fix/`, `docs/` o `test/` que vuelve a `develop` con `git merge --no-ff`.
Commits pequeños con Conventional Commits en español (`feat(api): …`, `test(bd): …`, `docs: …`).

El diagrama entidad-relación se regenera desde el esquema real con `database/er/generar.sh` (con la base
levantada); una prueba automática falla si la imagen no coincide con la base.

---

## 10. Autor

**Milton Javier Navarro Fuentes** · <navasmilton7@gmail.com>
