# Catálogo, tienda e inventario (RF-02, RF-03)

**Objetivo:** Catálogo con variantes administrado por el administrador, tienda pública con búsqueda y existencias que solo cambian por movimientos de kardex.

**Integración:** `8c3131d` (Merge feature/catalogo-inventario: catálogo, tienda e inventario con kardex (RF-02, RF-03))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-101 Solo un ADMIN activo crea, modifica o elimina categorías, productos y variantes (403 si no).
- **S2**: FR-102 Categoría: nombre único (sin distinguir mayúsculas). Con productos no se elimina (409 `CATEGORIA_CON_PRODUCTOS`); se puede desactivar y entonces sus productos no aparecen en la tienda.
- **S3**: FR-103 Producto se crea con al menos una variante, en una sola transacción.
- **S4**: FR-104 Variante: SKU único, se guarda en mayúsculas sin espacios, no se cambia después de creado. Precio > 0 con 2 decimales. Un valor por atributo (Talla, Color...); los atributos y valores se crean al vuelo si no existen. Dos variantes del mismo producto no pueden tener la misma combinación.
- **S5**: FR-105 La existencia nunca se edita directo: la inicial se registra como `ENTRADA` en kardex.
- **S6**: FR-106 Eliminar producto: si alguna variante tiene kardex, pedido, carrito o checkout → se desactiva (respuesta `accion: DESACTIVADO`); si no tiene historial → se borra (`accion: ELIMINADO`).
- **S7**: FR-107 Cambio de precio → bitácora `MODIFICAR` con `{Precio}` anterior/nuevo. El detalle de pedidos guarda su propio precio, así que no cambia.
- **S8**: FR-108 Búsqueda pública: precio del producto = mínimo de sus variantes activas; disponible = alguna variante activa con física − reservada > 0; orden por `nombre`, `precio`, `recientes`; página máx. 100. El texto busca en nombre, descripción y SKU, con comodines escapados.
- **S9**: FR-109 Detalle público de producto con variantes activas, atributos, imágenes y existencia disponible (nunca la reservada ni datos internos). Producto inactivo → 404.
- **S10**: FR-110 Entrada por compra (OPERADOR/ADMIN): cantidad > 0, motivo opcional.
- **S11**: FR-111 Ajuste (OPERADOR/ADMIN): cantidad ≠ 0 con signo, motivo obligatorio; no puede dejar la física negativa ni por debajo de lo reservado (422 `EXISTENCIA_INSUFICIENTE`).
- **S12**: FR-112 Todo movimiento bloquea la fila de la variante (UPDLOCK) y escribe kardex + bitácora en la misma transacción; dos ajustes simultáneos nunca dejan la existencia en negativo.
- **S13**: FR-113 Kardex consultable por variante, paginado, del más reciente al más antiguo.
- **S14**: FR-114 `VW_Inventario_DiferenciasKardex` lista variantes donde física ≠ suma del kardex (debe estar vacía).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S5, S10, S11, S12, S13, S14 | TDD | hecho | `9c830a2` → `b572c0e` |
| T2 | S1, S2, S3, S4, S6, S7, S8, S9 | TDD | hecho | `1a8891d` → `768bbed` |
| T3 | S1, S8, S9, S10, S11, S13 | TDD | hecho | `446a1d4` → `77bcc39` |
| T4 | S3, S5 | directo | hecho | `4b08de6` |
| T5 | S8, S11 | TDD | hecho | `767c257` → `5d74358` |
| T6 | — | directo | hecho | `211f076` |

**Riesgo:** alto: concurrencia de existencias (UPDLOCK, nunca negativas) y precios.

## Bitácora

- L1 · T1 · RED por orden de commits: `9c830a2` (test(db): stored procedures de inventario y kardex) precede a `b572c0e` (feat(db): movimientos de inventario con kardex, bitácora y verificación). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T2 · RED por orden de commits: `1a8891d` (test(db): stored procedures de catálogo) precede a `768bbed` (feat(db): stored procedures de catálogo con variantes, búsqueda y bitácora). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · T3 · RED por orden de commits: `446a1d4` (test(api): endpoints de catálogo, tienda e inventario) precede a `77bcc39` (feat(api): endpoints de catálogo, tienda e inventario). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L4 · T5 · RED por orden de commits: `767c257` (test: casos borde de la revisión de catálogo y paginación) precede a `5d74358` (fix: hallazgos de la revisión de catálogo y paginación). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L5 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/catalogo.sp` 35, `tests/db/inventario.sp` 13, `tests/api/catalogo` 21, `tests/api/inventario` 9 (78 pruebas de este módulo); suite completa 382/382 en verde.
- L6 · Tamaño: `768bbed` (811 líneas), `77bcc39` (744 líneas) superan la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
