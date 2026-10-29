# Datos de demostración

**Objetivo:** Seis meses de pedidos, pagos, devoluciones y carritos abandonados creados con los mismos procedimientos del API.

**Integración:** `892e656` (Merge feature/seed-pedidos: pedidos de demostración, tiempos y concurrencia)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual del enunciado del reto.

- **S1**: Scripts SQL versionados y numerados que crean la base de datos, sus objetos y los datos semilla de forma reproducible.
- **S2**: Entorno y documentación — README, semillas, decisiones documentadas e historial de commits (criterio de evaluación).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1 | directo | hecho | `442bedb` |
| T2 | S1 | directo | hecho | `147acdd` |
| T3 | S2 | directo | hecho | `b834640` |

**Riesgo:** bajo: datos solo en la base ShopCart; ShopCart_Test queda vacía.

## Bitácora

- L1 · Sin prueba automática propia. Evidencia: la suite completa quedó 382/382 en verde el 2026-10-29 y el resultado se revisó a mano (ver commits).

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
