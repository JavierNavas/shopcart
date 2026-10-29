# Checkout, direcciones y pago (RF-06)

**Objetivo:** Reservar existencia 15 minutos, cobrar con idempotencia y crear el pedido en una sola transacción.

**Integración:** `acda443` (Merge feature/checkout: direcciones, checkout y pago idempotente (RF-06))

**Estado:** cerrado · documentado en ODD de forma retroactiva el 2026-10-29.

## Especificaciones

Citadas tal cual de la especificación original del módulo (identificador FR entre paréntesis).

- **S1**: FR-501 Carrito vacío → CARRITO_VACIO; línea no disponible o sin existencia → CARRITO_CON_PROBLEMAS (422).
- **S2**: FR-502 Cupón con problema al iniciar → su código CUPON_* (422).
- **S3**: FR-503 Reserva con UPDATE condicional por variante en orden de IDVariante. Última unidad entre dos clientes a la vez: uno reserva, el otro EXISTENCIA_INSUFICIENTE con el nombre del producto. Sin sobreventa.
- **S4**: FR-504 Descuento del cupón repartido entre las líneas elegibles en proporción (la última línea absorbe el redondeo): suma de DescuentoLinea = Descuento del carrito.
- **S5**: FR-505 Envío: `CostoEnvio` (35) salvo Subtotal − Descuento ≥ `MontoEnvioGratis` (250) → 0.
- **S6**: FR-506 Pagar: checkout propio (otro → 404), Activo (si no → CHECKOUT_NO_ACTIVO 409), no vencido (CHECKOUT_VENCIDO 409), totalEsperado = Total (TOTAL_DISTINTO 409), carrito igual al congelado (CHECKOUT_DESACTUALIZADO 409).
- **S7**: FR-507 Una transacción: pedido (PendientePago → Pagado con historial), detalle congelado, reservada −, kardex VENTA, uso de cupón, pago Aprobado, checkout Pagado, carrito Convertido, clave Completada, bitácora.
- **S8**: FR-508 Idempotencia (R-01, ADR-18/19): misma clave + mismo contenido → mismo pedido (200, `repetido`); contenido distinto → 422; en proceso → 409; error de negocio queda guardado y se repite igual.
- **S9**: FR-509 Pago rechazado → nada se guarda salvo la clave Fallida (PAGO_RECHAZADO 402); la reserva sigue hasta vencer; otro intento usa clave nueva.
- **S10**: FR-510 Reserva vencida: el job la marca Vencido y libera la existencia; pagar un vencido → 409.
- **S11**: FR-511 IVA informativo = ROUND(Total − Total / (1 + PorcentajeIVA/100), 2).

## Tareas

| ID | Specs | Ruta | Estado | Commits |
|----|-------|------|--------|---------|
| T1 | S3, S7 | TDD | hecho | `20981d9` → `c759e37` |
| T2 | S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11 | TDD | hecho | `20981d9` → `8b2d1ce` |
| T3 | S6 | TDD | hecho | `86aa3dc` → `adc470b` |
| T4 | S6, S7 | TDD | hecho | `b4de76f` → `f227dee` → `3257068` |

**Riesgo:** alto: dinero, reserva concurrente de la última unidad e idempotencia del pago.

## Bitácora

- L1 · T1 · RED por orden de commits: `20981d9` (test: checkout con reserva, última unidad, pago idempotente y pedido atómico) precede a `c759e37` (fix(db): lecturas sin bloqueo y detalle agrupado por carrito para evitar deadlocks). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L2 · T2 · RED por orden de commits: `20981d9` (test: checkout con reserva, última unidad, pago idempotente y pedido atómico) precede a `8b2d1ce` (feat: direcciones, checkout con reserva de 15 minutos y pago idempotente que crea el pedido). Comprobado con `git merge-base --is-ancestor`; el rojo no se volvió a ejecutar.
- L3 · GREEN observado el 2026-10-29 (21:01 UTC) con `docker compose --profile dev run --rm dev npm --prefix backend test`: `tests/db/checkout.sp` 16, `tests/api/checkout` 6 (22 pruebas de este módulo); suite completa 382/382 en verde.
- L4 · Tamaño: `8b2d1ce` (1270 líneas) supera la guía de ~400 líneas por commit. Es historia ya entregada y no se reescribe; desde ahora los cortes se planifican por debajo de ese tamaño.
- L5 · T3 · Revisión de riesgos (2026-10-29): `totalEsperado` exigía un monto mayor que cero aunque la base admite pedidos de Q0.00. RED observado: la prueba de validación del pago falló; GREEN tras usar `montoNoNegativo`.
- L6 · T4 · Revisión de riesgos (2026-10-29): el pago copiaba la dirección sin comprobar que siguiera activa y el pedido perdía sus referencias (no había columna). RED observado: `referencias` llegó `null` y el pago se aprobó (201) con la dirección eliminada.
- L7 · T4 · GREEN observado: script `015_Ajuste_EntregaReferencias.sql` aplicado con `db-migrate`; `SP_Pedidos_CrearPedido` rechaza la dirección inactiva con 409 `CHECKOUT_DESACTUALIZADO` y congela `EntregaReferencias`. Diagrama ER regenerado (245 columnas).
- L8 · T3, T4 · Suite completa 387/387 en verde el 2026-10-29 (34 archivos); lint y typecheck sin errores.

**Siguiente paso:** ninguno.
