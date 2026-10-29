# Diagrama entidad-relación

**Objetivo:** Generar el diagrama desde el esquema real de SQL Server, por módulo y completo, en SVG y PDF, y detectar si queda desactualizado.

**Integración:** `45f5dc8` (Merge docs/er-autogenerado: diagrama entidad-relación generado desde SQL Server), `fa2a15c` (Merge fix/er-legible: diagrama entidad-relación con Graphviz por módulo, en SVG y PDF)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual del enunciado del reto.

- **S1**: Diagrama entidad-relación.
- **S2**: • README con instrucciones de instalación, decisiones técnicas, diagrama entidad-relación y credenciales de prueba.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2 | TDD | hecho | `e795919` → `2c874e5` |
| T2 | S1 | TDD | hecho | `571b6d4` → `2c874e5` |
| T3 | S1 | TDD | hecho | `423524d` → `3796973` |
| T4 | S2 | TDD | hecho | `008ebdf` → `3796973` |

**Riesgo:** bajo: documentación generada; no toca el esquema.

## Bitácora

- L1 · T1 · RED por orden de commits: `e795919` (test(bd): el diagrama entidad-relación debe coincidir con el esquema de SQL Server) precede a `2c874e5` (feat(bd): diagrama entidad-relación generado desde SQL Server en SVG y PNG). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T2 · RED por orden de commits: `571b6d4` (test(bd): las llaves foráneas compuestas se dibujan como una sola relación) precede a `2c874e5` (feat(bd): diagrama entidad-relación generado desde SQL Server en SVG y PNG). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · T3 · RED por orden de commits: `423524d` (test(bd): el diagrama entidad-relación se dibuja con Graphviz agrupado por módulo, en SVG y PDF) precede a `3796973` (feat(bd): diagrama entidad-relación con Graphviz agrupado por módulo, en SVG y PDF). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L4 · T4 · RED por orden de commits: `008ebdf` (test(bd): el diagrama entidad-relación se entrega en PDF y se enlaza al inicio del README) precede a `3796973` (feat(bd): diagrama entidad-relación con Graphviz agrupado por módulo, en SVG y PDF). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L5 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/diagrama-er` 6 (6 pruebas de este módulo); suite completa 382/382 en verde.
- L6 · Tamaño: `2c874e5` (415 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
