# Adopción de ODD en la Fase 1

**Objetivo:** Seguir el trabajo con ODD desde ahora y documentar la Fase 1 ya entregada con el mismo
formato, para luego revisar sus zonas de alto riesgo.

**Integración:** rama `docs/adopcion-odd` (desde `develop`).

**Estado:** en curso.

## Especificaciones

- **S1**: Historial de commits legible y progresivo; no se acepta un único commit al final.
- **S2**: Entorno y documentación — README, semillas, decisiones documentadas e historial de commits (criterio de evaluación).
- **S3**: Lógica de negocio — Cumplimiento de los criterios de aceptación de RF-01 a RF-09, incluidos los casos borde (criterio de evaluación).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2 | directo | hecho | este commit |
| T2 | S1, S2 | directo | hecho | este commit |
| T3 | S3 | TDD | pendiente | — |

- **T1:** `odd/README.md` con fases, formato, riesgos y el índice de documentos.
- **T2:** un documento por funcionalidad de la Fase 1, con requisitos citados, commits reales y evidencia.
- **T3:** revisión de riesgos de autenticación, checkout y pago, IDOR y concurrencia; cada hallazgo
  confirmado entra como tarea con prueba en rojo y corrección en el documento de su módulo.

**Riesgo:** bajo para T1 y T2 (documentación); T3 hereda el riesgo alto de lo que revisa.

## Bitácora

- L1 · T2 · `git merge-base --is-ancestor` confirmó para cada par de la Fase 1 que el commit `test(...)`
  precede a su `feat(...)` o `fix(...)`; ningún par quedó invertido.
- L2 · T2 · Suite 382/382 en verde el 2026-10-29 (21:01 UTC); el conteo por archivo de prueba está en la
  bitácora de cada documento y suma 382.
- L3 · T2 · Commits que superan ~400 líneas escritas (sin lockfile ni imágenes generadas): `ab5163d`,
  `1b8df6d`, `ad2e406`, `768bbed`, `77bcc39`, `362ca9a`, `4a78e65`, `59d2709`, `8b2d1ce`, `59ec3be`,
  `0ccb2fd`, `2c874e5`, `eb8663f`. No se reescribe la historia entregada.

**Siguiente paso:** T3, revisión de riesgos.
