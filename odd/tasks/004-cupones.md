# Cupones (RF-05)

**Objetivo:** Cupones con rechazos específicos, descuento calculado en la base y consumo atómico del límite de usos.

**Integración:** `9368fbe` (Merge feature/cupones: cupones con descuento en el carrito (RF-05))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-401 CRUD ADMIN (/api/admin/cupones): código único A-Z0-9_- (3..30, se guarda en mayúsculas, no cambia), tipo PORCENTAJE (≤100) o MONTO, vigencia desde < hasta, mínimo ≥ 0, límite total y por cliente opcionales, categoría opcional. Bitácora Cupones/Cupon. Eliminar: con usos o referencias en checkout/pedido → desactiva.
- **S2**: FR-402 Aplicar al carrito (POST /api/carrito/cupon, solo CLIENTE): un cupón por carrito (aplicar otro reemplaza). Rechazos específicos: CUPON_INVALIDO 404 (no existe o inactivo), CUPON_NO_VIGENTE, CUPON_VENCIDO, CUPON_AGOTADO, CUPON_LIMITE_CLIENTE, CUPON_MONTO_MINIMO (mensaje con el mínimo), CUPON_SIN_PRODUCTOS (categoría sin líneas), CARRITO_VACIO — todos 422.
- **S3**: FR-403 Descuento en la BD: base = líneas vendibles (de la categoría si aplica); PORCENTAJE = ROUND(base·v/100, 2); MONTO = MIN(v, base). Total nunca < 0. Mínimo se compara con la base (ADR-09).
- **S4**: FR-404 Si el cupón deja de cumplir (venció, se quitaron productos…), el carrito lo muestra con `problema` y descuento 0; no se quita solo.
- **S5**: FR-405 Consumo atómico (para checkout): SP interno RegistrarUso con UPDATE condicional del contador → el límite total se respeta con concurrencia; límite por cliente con HOLDLOCK. LiberarUso devuelve el uso (pedido cancelado).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S1, S2, S3, S4, S5 | TDD | hecho | `7a30ded` → `59d2709` |

**Riesgo:** alto: dinero (descuentos) y concurrencia del límite de usos.

## Bitácora

- L1 · T1 · RED por orden de commits: `7a30ded` (test: cupones con rechazos específicos, descuento en el carrito y límite con concurrencia) precede a `59d2709` (feat: cupones con rechazos específicos, descuento en el carrito y consumo atómico). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/cupones.sp` 24, `tests/api/cupones` 10 (34 pruebas de este módulo); suite completa 382/382 en verde.
- L3 · Tamaño: `59d2709` (986 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.

**Siguiente paso:** ninguno; cualquier hallazgo de la revisión de riesgos se agrega aquí como tarea nueva.
