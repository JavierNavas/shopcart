# Pedidos y devoluciones (RF-07)

**Objetivo:** Ciclo de vida del pedido con historial, cancelación con reintegro al inventario y devoluciones parciales.

**Integración:** `11843cd` (Merge feature/pedidos: pedidos, cancelación y devoluciones (RF-07))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-601 Listar: CLIENTE solo los suyos; OPERADOR/ADMIN todos con filtros estado, cliente, desde/hasta; paginado.
- **S2**: FR-602 Detalle con historial (anterior, nuevo, usuario, fecha, comentario), devoluciones y cliente. Ajeno → 404.
- **S3**: FR-603 Cambiar estado: transición en TransicionesPedido (si no → 409 TRANSICION_INVALIDA) y rol en TransicionPedidoRoles (si no → 403). DevueltoParcial/Devuelto solo vía devolución. Historial + bitácora. Doble barrera: el trigger TR_Pedidos_ValidarTransicion.
- **S4**: FR-604 Cancelar (cliente en PendientePago/Pagado; operador/admin hasta EnPreparacion): kardex CANCELACION por línea y se libera el uso del cupón (ADR-10). Nada se cancela desde Despachado.
- **S5**: FR-605 Devolución (OPERADOR/ADMIN) desde Entregado o DevueltoParcial, total o parcial por línea, con motivo. No más de lo vendido menos lo ya devuelto (422 DEVOLUCION_EXCEDIDA), también con concurrencia (UPDLOCK del pedido + CHECK CantidadDevuelta ≤ Cantidad). Reintegro prorrateado sobre TotalLinea (ya con su descuento); la última unidad de la línea absorbe el redondeo. Envío no se reintegra; el uso del cupón no se devuelve. Kardex DEVOLUCION. Estado → DevueltoParcial o Devuelto si ya no queda nada por devolver.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2, S3, S4, S5 | TDD | hecho | `b3443c2` → `59ec3be` |

**Riesgo:** alto: devoluciones de dinero, reintegro de existencias y acceso a pedidos ajenos.

## Bitácora

- L1 · T1 · RED por orden de commits: `b3443c2` (test: ciclo de vida del pedido, cancelación con reintegro y devoluciones parciales) precede a `59ec3be` (feat: ciclo de vida del pedido con historial, cancelación con reintegro y devoluciones parciales). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/pedidos.sp` 10, `tests/api/pedidos` 4 (14 pruebas de este módulo); suite completa 382/382 en verde.
- L3 · Tamaño: `59ec3be` (785 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
