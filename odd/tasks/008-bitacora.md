# Bitácora: consulta del administrador (RF-09)

**Objetivo:** Consulta paginada y filtrada de la bitácora inmutable, solo para el administrador.

**Integración:** `8bca10f` (Merge feature/bitacora: consulta de la bitácora (RF-09))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-801: `SP_Bitacora_Listar` solo para ADMIN activo (50003 PERMISO_DENEGADO).
- **S2**: FR-802: filtros opcionales: módulo (catálogo del CHECK), entidad, id de entidad, usuario, acción, `desde` (incluida) y `hasta` (excluida) como fecha-hora con zona (igual que pedidos).
- **S3**: FR-803: orden más reciente primero (Fecha DESC, IDBitacora DESC), paginado 1..100 con TotalFilas.
- **S4**: FR-804: cada fila trae quién (id, nombre, correo, rol; null = sistema), fecha, módulo, entidad, id, acción, valor anterior y nuevo como JSON (el API los devuelve ya como objetos).
- **S5**: FR-805: validaciones: módulo/acción fuera del catálogo, `desde` > `hasta`, paginación → 50001 VALIDACION.
- **S6**: FR-806: `GET /api/admin/bitacora` (ADMIN; operador 403), documentado en Scalar (tag Bitácora).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2, S3, S4, S5, S6 | TDD | hecho | `58bd9d1` → `c2c3e6c` |
| T2 | — | directo | hecho | `55190e8` |

**Riesgo:** medio: control de acceso a datos de auditoría.

## Bitácora

- L1 · T1 · RED por orden de commits: `58bd9d1` (test: consulta de la bitácora para el administrador con filtros) precede a `c2c3e6c` (feat: consulta de la bitácora para el administrador con filtro por módulo (RF-09)). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/bitacora.sp` 5, `tests/api/bitacora` 2 (7 pruebas de este módulo); suite completa 382/382 en verde.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
