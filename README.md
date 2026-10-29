# ShopCart

ShopCart es el sistema de una tienda en línea: los clientes arman un carrito, pagan y siguen su pedido;
el personal de la tienda administra productos, existencias, cupones y pedidos.

Este repositorio contiene **el servidor (API) y la base de datos**. Todo corre dentro de Docker, así que
no hace falta instalar Node.js ni SQL Server en tu computadora.

> **Estado actual:** está lista la base de datos completa, las cuentas de usuario (registro, inicio de
> sesión, roles y administración), el catálogo con su tienda pública, el inventario con kardex, el
> carrito, los cupones, el checkout con pago, la gestión de pedidos con devoluciones, los reportes del
> dashboard y la bitácora de auditoría. Es la Fase 1 completa (base de datos y API).

**Diagrama entidad-relación:** [PDF](database/er/ShopCart.pdf) · [SVG](database/er/ShopCart.svg) ·
[PNG](database/er/ShopCart.png) · explicado en la sección [8. Modelo de datos](#8-modelo-de-datos). Se genera
desde el esquema real de SQL Server (`database/er/generar.sh`).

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
| Operador | Gestionar existencias, pedidos y devoluciones | operador@shopcart.gt | Operador1234 |
| Cliente | Comprar y ver sus propios pedidos | cliente1@shopcart.gt | Cliente1234 |
| Cliente | (segundo cliente, para comprobar que uno no ve lo del otro) | cliente2@shopcart.gt | Cliente1234 |

Además hay 38 clientes más, `cliente3@shopcart.gt` a `cliente40@shopcart.gt`, todos con la contraseña
`Cliente1234`.

Si te equivocas de contraseña 4 veces, la cuenta se bloquea 1 hora (es una medida de seguridad).
Para desbloquearla de inmediato, reinicia la base como se explica en la sección 6.

### Datos de demostración

Para que el dashboard y los listados tengan algo que mostrar, la base `ShopCart` se carga con:

- **240 pedidos de los últimos 6 meses**, hechos con los mismos procedimientos que usa el API
  (carrito → checkout → pago → cambios de estado), así cada uno trae su kardex, su pago, su historial y
  su bitácora reales. Hay pedidos entregados, cancelados, con devoluciones parciales y totales, algunos
  con el cupón `BIENVENIDA10`, y unos cuantos de la última semana todavía en *Pagado*, *EnPreparacion* o
  *Despachado* para que el operador tenga trabajo.
- **14 carritos abandonados** (10 de clientes y 4 de invitados) de 1 a 12 días sin actividad.

Las fechas de cada pedido (creación, pago, historial y devoluciones) se reparten en esos 6 meses; el
kardex y la bitácora conservan la fecha en que se cargaron los datos, porque nunca se modifican. La
carga es reproducible: siempre salen los mismos pedidos.

### Tiempos medidos

Con esos datos, en una Mac con Apple Silicon (SQL Server emulado), peor tiempo de 5 llamadas al API:

| Consulta | Tiempo |
|----------|--------|
| Listado de pedidos (100 por página) | 64 ms |
| Pedidos filtrados por estado, página 3 | 25 ms |
| Resumen del dashboard (6 meses) | 42 ms |
| Ventas por día (6 meses, 181 días) | 48 ms |
| Ventas por categoría · top de productos | 27 ms · 29 ms |
| Carritos abandonados | 24 ms |
| Bitácora por módulo (100 por página) | 48 ms |
| Catálogo de la tienda (50 por página) | 26 ms |
| Existencias del inventario (100 por página) | 17 ms |

Todo queda muy por debajo del límite de 1 segundo.

---

## 5. Correr las pruebas automáticas

```bash
docker compose --profile dev run --build --rm dev npm --prefix backend test
```

La primera vez instala las dependencias del backend dentro del contenedor (tarda un par de minutos).
Corren unas 370 pruebas contra la base `ShopCart_Test`. Revisan que las tablas rechacen datos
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
  otro cambiando un número en la URL; si lo intenta, recibe 404 (como si no existiera). Una prueba
  recorre cada recurso de cliente (direcciones, checkout, pago, pedidos y carrito) intentándolo con otro
  cliente y comprueba que responde 404 y que nada cambió (`tests/api/idor.test.ts`).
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
  src/modules/       auth/, usuarios/, catalogo/, inventario/, carrito/, cupones/, direcciones/, checkout/, pedidos/ (luego reportes...)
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

Modelo normalizado (3FN). Cada tabla tiene llave primaria `IDNombre`, llaves foráneas, valores
únicos, reglas `CHECK` y valores por defecto. Los montos son `DECIMAL(18,2)` y las fechas se guardan en
UTC. Toda llave foránea de una tabla de movimientos tiene su índice.

<!-- ER:INICIO (generado por database/er/generar.sh; no editar a mano) -->
**31 tablas, 244 columnas y 54 llaves foráneas**, dibujadas a partir del
catálogo de SQL Server (no a mano) y agrupadas por módulo. Clic en la imagen para abrirla a tamaño real.

[![Modelo entidad-relación completo de ShopCart](database/er/ShopCart.svg)](database/er/ShopCart.svg)

Descargas: [PDF](database/er/ShopCart.pdf) · [SVG](database/er/ShopCart.svg) ·
[fuente Graphviz](database/er/ShopCart.dot).

**Cómo leerlo:** cada recuadro de color es un módulo. En cada tabla, **negrita** = llave primaria,
*cursiva* = llave foránea; `PK` llave primaria · `FK` llave foránea · `UK` valor único · `NULL` acepta nulos
(si no lo dice, es `NOT NULL`) · `DEFAULT` valor por defecto · `único (A, B)` restricción única compuesta.
Cada línea va de la columna FK a la columna que referencia: la pata de gallo marca el lado "muchos",
la línea doble el lado "uno", y la línea punteada indica que la FK es opcional (acepta `NULL`).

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

El diagrama se regenera con `database/er/generar.sh` (con la base levantada) cada vez que cambia el
esquema; una prueba automática falla si la imagen no coincide con la base.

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

Qué rol puede hacer cada cambio (cliente, operador, administrador o el sistema automáticamente) está
en la tabla `TransicionPedidoRoles`. Al pagar, el pedido se crea en *PendientePago* y pasa a *Pagado* en
la misma transacción (las dos líneas quedan en el historial). Un pago rechazado no crea pedido.

La regla se valida **dos veces**: el procedimiento `SP_Pedidos_CambiarEstado` revisa la transición y el
rol, y un trigger en `Pedidos` rechaza cualquier cambio que no esté en `TransicionesPedido`, aunque
alguien lo intente directo en la base. Cada cambio guarda quién lo hizo, cuándo, el estado anterior, el
nuevo y un comentario opcional. *DevueltoParcial* y *Devuelto* solo se alcanzan registrando una devolución.

---

## 9. Decisiones de diseño

| Tema | Decisión | Por qué |
|------|----------|---------|
| Cancelación de pedidos | El cliente cancela en *PendientePago* o *Pagado*; operador y administrador también en *EnPreparacion*. Desde *Despachado* nadie cancela. Cancelar devuelve cada unidad al inventario (kardex `CANCELACION`) y libera el uso del cupón. | Igual que la ventana de cancelación de tiendas en línea de la región: se puede cancelar hasta que el paquete sale. |
| Devoluciones | Las registra el operador o el administrador (quien recibe la mercadería), desde *Entregado* o *DevueltoParcial*, por línea y con motivo. Nunca más de lo vendido menos lo ya devuelto, ni con dos devoluciones simultáneas (probado). El reintegro de cada línea es su total (ya con su parte del descuento) repartido por unidad; al completar la línea se ajusta el redondeo, así la suma cuadra al centavo. El envío no se reintegra y el uso del cupón no se devuelve. Cada unidad vuelve al inventario (kardex `DEVOLUCION`). | Cumple RF-07: devoluciones parciales por línea sin pasarse de lo vendido, reflejadas en inventario y reportes. |
| Periodo de los reportes | Las fechas `desde` y `hasta` son días de Guatemala (UTC−6, sin horario de verano), ambos incluidos; sin fechas son los últimos 30 días y como máximo 10 años. Un pedido cuenta en el día en que se creó, y lo devuelto se resta en ese mismo día, así un periodo cerrado no cambia aunque luego haya devoluciones de otros días. Los periodos sin ventas aparecen en cero y la semana empieza el lunes. Las ventas por categoría y por producto no incluyen el envío. | Los totales cuadran con lo que ve el negocio en su hora local, la gráfica no salta días y los filtros usan el índice por fecha del pedido. |
| Carritos abandonados | Un carrito activo con productos cuya última actividad pasó hace más de `HorasCarritoAbandonado` horas (24, en la tabla `Parametros`; el reporte acepta otro valor). Incluye los de invitados. | El enunciado pide el reporte sin fijar el plazo; dejarlo como parámetro permite ajustarlo sin tocar código. |
| Clientes simultáneos sin bloqueos | Cuando un procedimiento guarda varias filas hijas de una vez (detalle del checkout, del pedido, de la devolución, la fusión del carrito), la base valida la llave foránea buscando solo la fila padre de esa operación (plan con *nested loops* fijo). Con otro plan recorría toda la tabla padre y dos clientes a la vez quedaban esperando cada uno la fila sin confirmar del otro (*deadlock*). Se encontró leyendo los grafos de bloqueo de SQL Server y hay una prueba con 8 compras simultáneas. | Pagar o iniciar un checkout nunca debe fallar porque otro cliente lo esté haciendo en el mismo momento. |
| Pedido completado (reportes) | Para los reportes y el dashboard cuenta como venta todo pedido **pagado en adelante** (pagado, en preparación, despachado, entregado y devuelto parcial o total). No cuentan los cancelados ni los pendientes de pago, y a las ventas se les resta lo reintegrado en devoluciones. | El dinero ya se cobró desde que el pedido se paga; esperar a la entrega dejaría fuera ventas reales. Así se cumple "solo pedidos completados, sin cancelados, descontando devoluciones". |
| Contraseñas | Se guardan con **argon2id** (m=19456, t=2, p=1), nunca en texto. Deben tener 8+ caracteres con mayúscula, minúscula y número. | argon2id es el algoritmo recomendado por OWASP. |
| Bloqueo por intentos | 4 intentos fallidos bloquean la cuenta 1 hora (configurable en la tabla `Parametros`). El login responde igual si el correo no existe o si la contraseña es incorrecta. | Frena a quien intenta adivinar contraseñas sin revelar qué correos existen. |
| Sesión | *Access token* JWT de 15 minutos. *Refresh token* de 7 días en una cookie `HttpOnly; Secure; SameSite=Strict` limitada a `/api/auth`; en la base solo se guarda su huella SHA-256. Cada renovación entrega un token nuevo, y si alguien reusa uno viejo se cierran todas las sesiones de esa cadena. | Un token robado sirve poco tiempo, y el robo se detecta. |
| Pagos repetidos (idempotencia) | Cada intento de pago lleva una **clave única** (UUID) en la cabecera `Idempotency-Key`. Si llega la misma petición dos veces (doble clic, red lenta), se devuelve el mismo pedido con `200` e `Idempotent-Replayed: true`, sin otro pedido ni otro cobro. Misma clave con otros datos → 422. Dos peticiones simultáneas con la misma clave → la segunda espera a la primera (o recibe 409 si tarda más de 5 s). La huella de la petición la calcula la base. Probado con 5 peticiones a la vez: un solo pedido. | Evita pedidos duplicados y cobros dobles. |
| Reintento tras un fallo | Si un pago falla, esa clave queda con ese resultado; para reintentar se usa una clave nueva. | La misma clave siempre da la misma respuesta. |
| Reserva de existencias | El detalle del checkout activo es la reserva (cantidad y precio congelados) y se refleja en `Variantes.ExistenciaReservada`. | No se duplican datos en otra tabla. |
| Quién gestiona qué | El catálogo (categorías, productos, variantes, precios) solo lo modifica un administrador. El inventario (entradas, ajustes, kardex) lo manejan operadores y administradores. La búsqueda y el detalle de la tienda son públicos. | Separación de funciones, como en una tienda real. |
| Existencia inicial | La existencia nunca se escribe directo: al crear una variante, su existencia inicial entra al kardex como `ENTRADA`. | Así siempre se cumple que la existencia es la suma del kardex. |
| Eliminar o desactivar | Un producto con historial (kardex, pedidos, carritos) se desactiva y deja de verse en la tienda; uno sin historial se borra. Una categoría con productos o cupones no se borra: se desactiva. Se pueden crear productos en una categoría inactiva para prepararlos y publicarlos todos juntos al activarla. El SKU (solo letras sin acento, números, `.`, `-`, `_`) no cambia después de creado. | No se pierde la trazabilidad de lo que ya se vendió o movió. |
| Precio en la tienda | El precio de un producto es el menor de sus variantes activas ("desde Q99.90"); los filtros de rango y el orden usan ese valor. "Disponible" = alguna variante con existencia física menos reservada mayor que cero. | Es lo que el cliente ve en el listado. |
| Ajustes de inventario | Cantidad con signo (+ suma, − resta) y motivo obligatorio. No puede dejar la existencia negativa ni por debajo de lo reservado. Cada movimiento bloquea la fila de la variante, así que dos ajustes simultáneos nunca dejan la existencia en negativo. | Cumple RF-03 incluso con varios operadores a la vez. |
| Carrito | Invitado identificado por un token que genera la base (cabecera `X-Carrito-Token`); el cliente, por su sesión. Al iniciar sesión se fusiona: se suman cantidades sin pasar de lo disponible. Nunca se agrega más de lo disponible (física − reservada). El precio es el actual de la variante; el pedido lo congela. Lo que deja de venderse queda marcado y no suma al total. Operadores y administradores no tienen carrito. | Cumple RF-04 sin poder ver el carrito de otro (no hay id en la URL) y con montos exactos. |
| Cupones | Un cupón por carrito (aplicar otro lo reemplaza). El de categoría descuenta solo esos productos y su mínimo se mide contra ellos. El descuento lo calcula la base y nunca pasa del subtotal, así el total no queda negativo. Cada rechazo tiene su código (`CUPON_VENCIDO`, `CUPON_AGOTADO`, `CUPON_MONTO_MINIMO`...). El uso se cuenta al crear el pedido, bloqueando la fila del cupón: con 3 usos disponibles y 8 pedidos a la vez, solo 3 lo consiguen (probado). Si el pedido se cancela, el uso se devuelve. | Cumple RF-05, incluido el límite con concurrencia. |
| Checkout y reserva | Iniciar el pago congela precios, descuento y envío y **reserva la existencia 15 minutos** (configurable). Cada variante se reserva con un `UPDATE` condicional ("solo si alcanza"), en orden de variante para evitar deadlocks: con la última unidad y dos clientes a la vez, uno la reserva y el otro recibe `EXISTENCIA_INSUFICIENTE` con el nombre del producto (probado). Un checkout activo por cliente: iniciar otro cancela el anterior y devuelve su reserva. Si el carrito cambia después de iniciar, pagar responde `CHECKOUT_DESACTUALIZADO`. Cada minuto un proceso libera las reservas vencidas, y el pago revisa el vencimiento por su cuenta. | Cumple RF-06 sin sobreventa y con la reserva que se libera sola (RF-07). |
| Pedido atómico | Pagar guarda en **una sola transacción**: pedido (con copia de la dirección), detalle congelado (SKU, nombre, variante, precio, descuento), salida de inventario en el kardex, uso del cupón, pago, historial de estados, checkout pagado y carrito convertido. Si algo falla (por ejemplo, el cupón se agotó un instante antes), no queda nada guardado y la reserva sigue (probado). | Cumple el criterio "se guardan juntos o no se guarda nada". |
| Envío, descuento por línea e IVA | Envío Q35, gratis cuando subtotal − descuento llega a Q250 (tabla `Parametros`). El descuento del cupón se reparte entre las líneas en proporción a su total y la mayor absorbe el redondeo, así la suma cuadra al centavo (sirve para devoluciones parciales). IVA informativo = total − total / 1.12, ya incluido en los precios. | Montos exactos con `DECIMAL(18,2)`, calculados en la base. |
| Pago simulado | La pasarela es simulada dentro del API: aprueba cualquier tarjeta salvo la terminada en `0000`, que se rechaza para poder ver el flujo. Solo se reciben y guardan los últimos 4 dígitos. Un rechazo no crea pedido: la reserva sigue hasta vencer y se puede reintentar con otra clave. | El enunciado no pide una pasarela real; nunca se manejan números de tarjeta completos. |
| Lecturas sin bloqueo | Las bases usan `READ_COMMITTED_SNAPSHOT`: una lectura ve la última versión confirmada en lugar de esperar a que otra transacción termine de escribir. Lo que necesita exclusión (reservas, cupones, claves de idempotencia, último administrador) toma su candado explícito. Se activó al observar deadlocks entre lecturas de carritos y checkouts de clientes distintos; con esto la suite completa pasa 5 de 5 veces. | Menos bloqueos y ningún deadlock, sin perder las garantías de concurrencia. |
| Bitácora | Cada procedimiento que crea, modifica, desactiva, elimina o cambia de estado algo en usuarios, catálogo y precios, inventario (todo movimiento del kardex), cupones o pedidos escribe en la bitácora **en la misma transacción**: si el cambio se deshace, su registro también. Guarda quién, cuándo, la entidad y los valores anterior y nuevo en JSON. La aplicación no puede escribir registros sueltos ni leer la tabla directo, y nadie puede modificarlos ni borrarlos (ni siquiera `sa`). Las lecturas y los cambios del carrito no se registran. | Trazabilidad confiable: no hay cambio sin registro ni registro sin cambio. El carrito cambia a cada momento y no aporta a la auditoría. |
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

**Direcciones (cliente)**: todas bajo `/direcciones`

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /` · `POST /` | Mis direcciones · registrar una (quién recibe, dirección, zona, municipio, departamento, teléfono) |
| `PUT /:id` · `DELETE /:id` | Modificar · eliminar (los pedidos conservan su copia de la dirección) |

**Checkout y pago (cliente)**: todas bajo `/checkout`

| Método y ruta | Qué hace |
|---------------|----------|
| `POST /` | Inicia el pago con `{ "idDireccion": 1 }`: congela el carrito y reserva la existencia 15 minutos |
| `GET /:id` · `DELETE /:id` | Ver el checkout (con `segundosRestantes` para el temporizador) · cancelarlo y liberar la reserva |
| `POST /:id/pagar` | Paga con la cabecera `Idempotency-Key: <uuid>` y `{ "totalEsperado": 155, "tarjeta": { "ultimosDigitos": "4242" } }`; devuelve el pedido (`SC-00000001`) |

Para probarlo en Scalar: inicia sesión como `cliente1@shopcart.gt`, agrega un producto al carrito, registra
una dirección, inicia el checkout y paga con una clave cualquiera (por ejemplo
`3f1c2a9e-5b7d-4c8e-9a01-2b3c4d5e6f70`). Repite el mismo pago: verás el mismo pedido y la cabecera
`Idempotent-Replayed: true`. Con `"ultimosDigitos": "0000"` el pago se rechaza.

**Pedidos**: todas bajo `/pedidos`

| Método y ruta | Quién | Qué hace |
|---------------|-------|----------|
| `GET /` | Todos con sesión | El cliente ve los suyos; operador y administrador todos, con filtros `estado`, `idCliente`, `desde`, `hasta`, `page`, `pageSize` |
| `GET /:id` | Todos con sesión | Detalle con líneas, dirección, historial de estados y devoluciones (el de otro cliente responde 404) |
| `POST /:id/estado` | Según el rol | `{ "estado": "EnPreparacion", "comentario": "..." }`; la base valida la transición y el rol |
| `POST /:id/devoluciones` | Operador y administrador | `{ "motivo": "Talla incorrecta", "lineas": [{ "idPedidoDetalle": 1, "cantidad": 1 }] }` |

**Bitácora (solo administrador)**: `GET /admin/bitacora` con filtros `modulo` (Usuarios, Catalogo,
Inventario, Cupones, Pedidos), `entidad` e `idEntidad` (por ejemplo `Pedido` y `1`), `idUsuario`,
`accion`, `desde` y `hasta` (con zona horaria), `page` y `pageSize`. Del más reciente al más antiguo,
con quién lo hizo (`usuario: null` = el sistema) y los valores anterior y nuevo.

**Reportes (solo administrador)**: todas bajo `/admin/reportes`, con `desde` y `hasta` en formato
`YYYY-MM-DD` (días de Guatemala, ambos incluidos; sin fechas, los últimos 30 días)

| Método y ruta | Qué hace |
|---------------|----------|
| `GET /resumen` | Pedidos, ventas brutas, devoluciones, ventas netas, ticket promedio, unidades, cancelados y carritos abandonados del periodo |
| `GET /ventas` | Ventas por `agrupacion` = `DIA`, `SEMANA` (desde el lunes) o `MES`, con los periodos sin ventas en cero |
| `GET /ventas-por-categoria` | Pedidos, unidades, ventas netas y porcentaje del total por categoría |
| `GET /top-productos` | Los más vendidos por unidades netas; `limite` de 1 a 50 (10 por defecto) |
| `GET /carritos-abandonados` | Carritos con productos sin actividad desde hace `horas` (24 por defecto), de clientes e invitados, paginado |


Registro, login y renovación permiten `RATE_LIMIT_AUTH_MAX` intentos por minuto desde la misma IP
(10 por defecto); después responden 429.

Códigos de respuesta más comunes: `400` datos inválidos · `401` sin sesión o sesión vencida ·
`403` tu rol no tiene permiso · `404` no existe (o no es tuyo) · `409` conflicto (por ejemplo, correo
ya registrado) · `402` pago rechazado · `422` regla de negocio (por ejemplo, último administrador) · `423` cuenta bloqueada ·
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
feature/checkout                 direcciones, checkout con reserva y pago idempotente que crea el pedido
feature/pedidos                  ciclo de vida del pedido, cancelación con reintegro y devoluciones
docs/pedido-completado           definición de pedido completado para los reportes
feature/reportes                 reportes del dashboard y pagos simultáneos sin bloqueos
feature/bitacora                 consulta de la bitácora para el administrador
feature/seed-pedidos             240 pedidos de demostración, tiempos medidos y clientes simultáneos sin bloqueos
test/idor-transversal            un cliente nunca alcanza los recursos de otro
```
