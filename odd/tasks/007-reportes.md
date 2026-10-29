# Dashboard y reportes (RF-08)

**Objetivo:** Reportes del administrador: ventas por periodo, por categoría, productos más vendidos y carritos abandonados.

**Integración:** `9be6b1f` (Merge feature/reportes: reportes del dashboard (RF-08) y pagos simultáneos sin bloqueos), `7a84dee` (Merge docs/pedido-completado: definición para reportes)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-701 Ventas por DIA/SEMANA (lunes)/MES: Pedidos, VentasBrutas, Devoluciones, VentasNetas, TicketPromedio; periodos sin ventas aparecen en 0 (GENERATE_SERIES).
- **S2**: FR-702 Resumen (KPI): pedidos, ventas netas, devoluciones, ticket promedio, unidades vendidas, pedidos cancelados y carritos abandonados del periodo.
- **S3**: FR-703 Ventas por categoría (con % del total) y FR-704 top N productos (1–50, por defecto 10) por unidades netas.
- **S4**: FR-705 Carritos abandonados: activos con productos y sin actividad hace más de `horas` (por defecto HorasCarritoAbandonado = 24), opcional rango de última actividad, paginado, incluye invitados.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | — | TDD | hecho | `be3edd7` → `687cf57` |
| T2 | S1, S2, S3, S4 | TDD | hecho | `7b1e02b` → `0ccb2fd` |
| T3 | — | directo | hecho | `c09b4ed` → `84f4960` |

**Riesgo:** medio: solo lectura, pero los montos deben cuadrar con lo cobrado y devuelto.

## Bitácora

- L1 · T1 · RED por orden de commits: `be3edd7` (test: pagos simultáneos de clientes distintos no se bloquean) precede a `687cf57` (fix: la FK del detalle del pedido se valida con seek de su propia fila para que pagos simultáneos no se bloqueen). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T2 · RED por orden de commits: `7b1e02b` (test: reportes de ventas, categorías, top productos y carritos abandonados) precede a `0ccb2fd` (feat: reportes de ventas por periodo, categorías, top productos y carritos abandonados (RF-08)). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/reportes.sp` 6, `tests/api/reportes` 3 (9 pruebas de este módulo); suite completa 382/382 en verde.
- L4 · Tamaño: `0ccb2fd` (617 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
