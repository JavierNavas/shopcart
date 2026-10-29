# Carrito de compras (RF-04)

**Objetivo:** Carrito de cliente e invitado con totales calculados en la base y fusión al iniciar sesión.

**Integración:** `ab755d7` (Merge feature/carrito: carrito de cliente e invitado con fusión (RF-04))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-301 El dueño del carrito sale del JWT (cliente) o del token de invitado (cabecera `X-Carrito-Token`, UUID generado por el servidor). Nunca hay IDCarrito en la URL (sin IDOR posible).
- **S2**: FR-302 Solo CLIENTE o invitado tienen carrito; OPERADOR/ADMIN → 403.
- **S3**: FR-303 Agregar suma a la línea existente; cambiar cantidad la fija; cantidad 1..1000 (400 fuera de rango).
- **S4**: FR-304 No se agrega ni se fija más que la existencia disponible (física − reservada) → 422 EXISTENCIA_INSUFICIENTE.
- **S5**: FR-305 Variante inexistente, inactiva, de producto o categoría inactivos → 404 (igual que la tienda).
- **S6**: FR-306 Precio = precio actual de la variante (el carrito no congela precios; el pedido sí).
- **S7**: FR-307 Respuesta: líneas (variante, SKU, producto, atributos, imagen, precio, cantidad, disponible, total línea, problema: NULL | NO_DISPONIBLE | EXISTENCIA_INSUFICIENTE) y resumen (artículos, subtotal, descuento, total).
- **S8**: FR-308 Descuento = 0 hasta RF-05 (cupones); total = subtotal − descuento, nunca < 0.
- **S9**: FR-309 Fusión: suma cantidades por variante topadas al disponible; líneas no vendibles se descartan; el carrito de invitado queda `Fusionado`; repetir la fusión no duplica.
- **S10**: FR-310 Token desconocido, fusionado o convertido: GET devuelve carrito vacío; agregar crea uno nuevo con token nuevo.
- **S11**: FR-311 Cada cambio actualiza UltimaActividadEn (base del reporte de carritos abandonados).
- **S12**: FR-312 Concurrencia: dos "agregar" simultáneos del mismo cliente no crean dos carritos ni pasan del disponible.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12 | TDD | hecho | `fd1e9fe` → `4a78e65` |

**Riesgo:** alto: el dueño del carrito sale del JWT o del token de invitado (autorización).

## Bitácora

- L1 · T1 · RED por orden de commits: `fd1e9fe` (test: carrito de cliente e invitado con totales, existencia y fusión) precede a `4a78e65` (feat: carrito de cliente e invitado con totales en la base y fusión al iniciar sesión). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/carrito.sp` 22, `tests/api/carrito` 9 (31 pruebas de este módulo); suite completa 382/382 en verde.
- L3 · Tamaño: `4a78e65` (678 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
