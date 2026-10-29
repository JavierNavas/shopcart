# Documentación del API (OpenAPI 3.1 y Scalar)

**Objetivo:** Publicar el contrato del API generado desde los esquemas zod y una guía para probarlo paso a paso en /api/docs.

**Integración:** `344c971` (Merge feature/documentacion-api-scalar: OpenAPI 3.1 y Scalar en /api/docs), `33a12a3` (Merge docs/redaccion-usted: guía de prueba en /api/docs, token persistente y redacción de usted)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual del enunciado del reto.

- **S1**: Backend — Arquitectura por capas, validación, manejo de errores, seguridad, documentación de la API y apego al estándar de código (criterio de evaluación).
- **S2**: Portabilidad — El proyecto corre en una máquina limpia siguiendo solo el README.

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1 | TDD | hecho | `f0f6e0f` → `362ca9a` |
| T2 | S1, S2 | TDD | hecho | `b4f692e` → `c33fc7a` |
| T3 | S2 | directo | hecho | `87f829b` |

**Riesgo:** bajo: documentación; no cambia reglas de negocio.

## Bitácora

- L1 · T1 · RED por orden de commits: `f0f6e0f` (test(api): documentación OpenAPI y Scalar) precede a `362ca9a` (feat(api): documentación OpenAPI 3.1 generada desde los esquemas y Scalar en /api/docs). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T2 · RED por orden de commits: `b4f692e` (test(api): la documentación guía la prueba paso a paso y conserva el token al recargar) precede a `c33fc7a` (feat(api): guía paso a paso en /api/docs y token conservado al recargar la página). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/api/documentacion` 11 (11 pruebas de este módulo); suite completa 382/382 en verde.
- L4 · Tamaño: `362ca9a` (609 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
