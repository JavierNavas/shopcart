import { z } from 'zod';

// Esquemas y helpers que comparten los módulos del API.

/** Tope de INT en SQL Server: un id mayor no existe y no debe llegar al driver. */
const MAX_INT = 2_147_483_647;

export const id = z.coerce.number().int().positive('Id no válido').max(MAX_INT, 'Id no válido');
export const idParams = z.object({ id });

/** Número opcional de la query string: un campo vacío ("?precioMin=") equivale a no enviarlo. */
export const numeroOpcional = (esquema: z.ZodNumber) =>
  z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().pipe(esquema).optional());

export const paginacion = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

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

export interface Pagina<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/**
 * Ejecuta una consulta paginada cuyas filas traen TotalFilas (COUNT(*) OVER()).
 * Si la página pedida queda después de la última no hay filas de donde leer el total,
 * así que se consulta la primera fila para informarlo igual.
 */
export async function consultarPagina<F extends { TotalFilas: number }, T>(
  consulta: (page: number, pageSize: number) => Promise<F[]>,
  page: number,
  pageSize: number,
  mapear: (fila: F) => T,
): Promise<Pagina<T>> {
  const filas = await consulta(page, pageSize);
  const primera = filas.length === 0 && page > 1 ? (await consulta(1, 1))[0] : filas[0];
  return { items: filas.map(mapear), page, pageSize, total: primera?.TotalFilas ?? 0 };
}

export const direccionSql = (order: 'asc' | 'desc') => (order === 'asc' ? 'ASC' : 'DESC');

/** Atributos de una variante tal como los arma la BD (`[{ Atributo, Valor }]`) → `{ Talla: 'M' }`. */
export const atributosComoObjeto = (lista: { Atributo: string; Valor: string }[] | null | undefined) =>
  Object.fromEntries((lista ?? []).map((a) => [a.Atributo, a.Valor]));
