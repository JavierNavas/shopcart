import { z } from 'zod';

// Esquemas zod que comparten los módulos del API.

/** Tope de INT en SQL Server: un id mayor no existe y no debe llegar al driver. */
const MAX_INT = 2_147_483_647;

export const id = z.coerce.number().int().positive('Id no válido').max(MAX_INT, 'Id no válido');
/** La versión que se leyó antes de editar: si ya cambió, guardar se rechaza (`EDICION_DESACTUALIZADA`). */
export const versionEdicion = z
  .number('Es obligatoria')
  .int('Versión no válida')
  .positive('Versión no válida')
  .max(MAX_INT);
export const idParams = z.object({ id });

/** Número opcional de la query string: un campo vacío ("?precioMin=") equivale a no enviarlo. */
export const numeroOpcional = (esquema: z.ZodNumber) =>
  z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().pipe(esquema).optional());

/** Id opcional en la query string (por ejemplo, `?idCliente=`). */
export const idOpcional = numeroOpcional(
  z.number().int('Id no válido').positive('Id no válido').max(MAX_INT, 'Id no válido'),
);

export const paginacion = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

/**
 * `sort` usa el nombre del campo en la respuesta y se traduce a la lista blanca del SP; cualquier
 * otro valor es 400 aquí mismo. Sin parámetros, cada listado conserva su orden natural.
 */
export function ordenQuery<Campo extends string>(
  columnas: Record<Campo, string>,
  campo: NoInfer<Campo>,
  direccion: 'asc' | 'desc',
) {
  const nombres = Object.keys(columnas) as [Campo, ...Campo[]];
  return {
    sort: z
      .enum(nombres)
      .default(campo as never)
      .transform((nombre) => columnas[nombre as Campo]),
    order: z
      .enum(['asc', 'desc'])
      .default(direccion)
      .transform((valor) => (valor === 'asc' ? 'ASC' : 'DESC')),
  };
}

/** Monto en quetzales: positivo y con máximo 2 decimales (no se redondea en silencio). */
const dosDecimales = (v: number) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;

/** Monto que puede ser cero (por ejemplo, un mínimo de compra). */
export const montoNoNegativo = z
  .number('Debe ser un número')
  .min(0, 'No puede ser negativo')
  .max(1_000_000_000, 'Monto demasiado grande')
  .refine(dosDecimales, 'Máximo 2 decimales');

export const dinero = z
  .number('Debe ser un número')
  .positive('Debe ser mayor que cero')
  .max(1_000_000_000, 'Monto demasiado grande')
  .refine(dosDecimales, 'Máximo 2 decimales');

/** Fecha ISO 8601 con zona horaria: no hay dudas de a qué hora del día se refiere. */
export const fechaConZona = z.iso
  .datetime({ offset: true, error: 'Fecha ISO 8601 con zona horaria, por ejemplo 2026-11-01T00:00:00-06:00' })
  .transform((texto) => new Date(texto));
