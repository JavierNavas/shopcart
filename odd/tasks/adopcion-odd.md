# Adopción de ODD en la Fase 1

**Objetivo:** Seguir el trabajo con ODD desde ahora y documentar la Fase 1 ya entregada con el mismo
formato, para luego revisar sus zonas de alto riesgo.

**Integración:** rama `docs/adopcion-odd` (desde `develop`).

**Estado:** cerrado el 2026-10-29.

## Especificaciones

- **S1**: Historial de commits legible y progresivo; no se acepta un único commit al final.
- **S2**: Entorno y documentación — README, semillas, decisiones documentadas e historial de commits (criterio de evaluación).
- **S3**: Lógica de negocio — Cumplimiento de los criterios de aceptación de RF-01 a RF-09, incluidos los casos borde (criterio de evaluación).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2 | directo | hecho | `b39294c` |
| T2 | S1, S2 | directo | hecho | `b39294c`, `ce1dc39` |
| T3 | S3 | TDD | hecho | ver documentos de cada módulo |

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
- L4 · T3 · Revisión de autenticación, carrito, checkout y pago, pedidos, IDOR y permisos SQL: 10 hallazgos,
  4 confirmados y corregidos con prueba en rojo primero: bloqueo de cuenta uniforme
  ([001](001-modelo-datos-auth.md) T10), `ERROR_INTERNO` → 503 ([errores-logs](errores-logs.md) T2), total cero
  y dirección eliminada o sin referencias ([005](005-checkout.md) T3–T4).
- L5 · T3 · Decisiones, no defectos, anotadas en el README: el bloqueo indica que la cuenta existe (costo de
  frenar la fuerza bruta) y dos renovaciones simultáneas con la misma cookie cuentan como reuso (el frontend
  de la Fase 2 renovará una sola vez). Para la Fase 2: el carrito muestra la reserva propia como falta de
  existencia mientras el checkout está abierto.
- L6 · T3 · Descartados: espera entre pagos de clientes distintos (no observada; la prueba de 8 pagos
  simultáneos pasa), validación de id duplicada y candado exclusivo al leer el carrito (limpieza, sin impacto).
- L7 · T3 · Suite completa 387/387 en verde el 2026-10-29; lint y typecheck sin errores.

**Siguiente paso:** ninguno; la Fase 2 se trabaja con ODD desde su primer cambio.
