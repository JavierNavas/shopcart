# Manejo central de errores y registros

**Objetivo:** Un único manejador traduce los errores de los procedimientos a HTTP, con requestId y registros sin datos sensibles.

**Integración:** `f57e935` (Merge feature/manejo-errores-logs: errores en un solo lugar con log detallado y requestId)

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual del enunciado del reto.

- **S1**: • Manejo centralizado de errores con respuestas consistentes y códigos HTTP correctos.
- **S2**: Backend — Arquitectura por capas, validación, manejo de errores, seguridad, documentación de la API y apego al estándar de código (criterio de evaluación).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2 | TDD | hecho | `c822f68` → `560fa68` |
| T2 | S1 | TDD | hecho | `32b06bc` → `5e702b7` |

**Riesgo:** medio: los registros no deben filtrar contraseñas, tokens ni cookies.

## Bitácora

- L1 · T1 · RED por orden de commits: `c822f68` (test(api): manejo central de errores con log detallado e identificador de petición) precede a `560fa68` (feat(api): manejo central de errores con log detallado e identificador de petición). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/api/errores` 8 (8 pruebas de este módulo); suite completa 382/382 en verde.
- L3 · T2 · Revisión de riesgos (2026-10-29): un `THROW 50000 'ERROR_INTERNO|…'` (por ejemplo, el candado del carrito ocupado más de 10 s) respondía 422, como si los datos fueran inválidos.
- L4 · T2 · RED observado: el caso 50000 de `tests/api/infra.test.ts` falló (estado distinto de 503).
- L5 · T2 · GREEN observado: `tests/api/infra` 15 en verde; `ERROR_INTERNO` responde 503.

**Siguiente paso:** ninguno.
