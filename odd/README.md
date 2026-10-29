# Seguimiento del trabajo (ODD)

El proyecto se trabaja con **ODD (Organic Driven Development)**: cada cambio se clasifica antes de
empezar, el trabajo grande se sigue en un documento con especificaciones, tareas y evidencia, y nada se
marca como hecho sin una prueba observada.

## Fases de cada cambio

1. **Autorizar:** el cambio está pedido o aprobado.
2. **Explorar:** leer el código y la base que toca antes de decidir nada.
3. **Resolver dudas:** lo que el enunciado no fija se decide y queda en el README (*Decisiones de diseño*).
4. **Clasificar:** pequeño o grande, con la prueba de retomar (abajo).
5. **Seguir:** el trabajo grande abre su documento en `odd/tasks/`.
6. **Implementar:** prueba en rojo → código mínimo en verde → refactor, en cortes de ~400 líneas.
7. **Cerrar:** evidencia en la bitácora del documento, merge a `develop` y tareas marcadas.

## Pequeño o grande

**Prueba de retomar:** si otra persona puede terminar el trabajo solo con la petición y `git diff`, es
pequeño y no lleva documento. Si necesita saber qué se decidió, qué falta o qué se probó, es grande y lleva
`odd/tasks/<funcionalidad>.md`.

## Formato del documento

```markdown
# Título (RF-xx)
**Objetivo:** · **Integración:** ramas y merges · **Estado:**

## Especificaciones
- **S1**: requisito citado tal cual (enunciado o especificación del módulo)

## Tareas
| ID | Specs | Ruta | Estado | Commits |
| T1 | S1, S2 | TDD | hecho | `test` → `feat` |

**Riesgo:** bajo · medio · alto, y por qué

## Bitácora
- L1 · T1 · evidencia observada (comando, resultado, fecha)
```

- **S#** son requisitos citados, nunca parafraseados. **T#** son cortes de trabajo con sus commits.
  **L#** es evidencia observada: la salida de un comando, no una intención.
- **Ruta:** `TDD` (commit `test(...)` en rojo y luego `feat(...)`), `prueba` (solo agrega pruebas) o
  `directo` (documentación, datos o infraestructura sin comportamiento que probar).
- Una tarea pasa a **hecho** solo cuando la bitácora muestra la prueba en verde.

## Revisión según el riesgo

| Riesgo | Cuándo se revisa |
|--------|------------------|
| Bajo | Sin revisión aparte; basta con la suite en verde |
| Medio | Al cerrar el corte, antes del merge a `develop` |
| Alto | De inmediato, antes de seguir con la siguiente tarea |

**Alto riesgo en ShopCart:** autenticación y sesión; autorización y acceso entre clientes (IDOR); dinero
(checkout, pago, cupones, devoluciones, montos); concurrencia de existencias y reservas; migraciones y
permisos de SQL Server; secretos y configuración.

## Documentos

| Documento | Módulo | Riesgo |
|-----------|--------|--------|
| [001-modelo-datos-auth](tasks/001-modelo-datos-auth.md) | RF-01 | Alto |
| [002-catalogo-inventario](tasks/002-catalogo-inventario.md) | RF-02, RF-03 | Alto |
| [003-carrito](tasks/003-carrito.md) | RF-04 | Alto |
| [004-cupones](tasks/004-cupones.md) | RF-05 | Alto |
| [005-checkout](tasks/005-checkout.md) | RF-06 | Alto |
| [006-pedidos](tasks/006-pedidos.md) | RF-07 | Alto |
| [007-reportes](tasks/007-reportes.md) | RF-08 | Medio |
| [008-bitacora](tasks/008-bitacora.md) | RF-09 | Medio |
| [idor-transversal](tasks/idor-transversal.md) | RF-01 | Alto |
| [errores-logs](tasks/errores-logs.md) | Backend | Medio |
| [documentacion-api](tasks/documentacion-api.md) | Backend | Bajo |
| [datos-demostracion](tasks/datos-demostracion.md) | Semillas | Bajo |
| [diagrama-er](tasks/diagrama-er.md) | Entregable | Bajo |
| [readme-fase-1](tasks/readme-fase-1.md) | Entregable | Bajo |
| [adopcion-odd](tasks/adopcion-odd.md) | Proceso | Bajo |

Los documentos de la Fase 1 se escribieron después de entregarla, a partir de los commits y de una
corrida de la suite (382/382 el 2026-10-29). El orden prueba → código se comprobó en Git; el rojo de
cada prueba no se volvió a ejecutar.
