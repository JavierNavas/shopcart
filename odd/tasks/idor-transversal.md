# Ningún cliente alcanza datos de otro (RF-01)

**Objetivo:** Probar en cada recurso de cliente que cambiar un id en la URL o el body no expone ni modifica datos ajenos.

**Integración:** `dd5b500` (Merge test/idor-transversal: pruebas de acceso entre clientes)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual del enunciado del reto.

- **S1**: • Las restricciones se validan en el backend. Cambiar el identificador de un pedido, carrito o dirección en la URL o en el body no debe exponer ni modificar datos de otro cliente.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1 | prueba | hecho | `dcebd6a` |

**Riesgo:** alto: autorización entre clientes.

## Bitácora

- L1 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/api/idor` 4 (4 pruebas de este módulo); suite completa 382/382 en verde.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
