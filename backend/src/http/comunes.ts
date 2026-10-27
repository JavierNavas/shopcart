import { z } from 'zod';

// Esquemas y helpers que comparten los módulos del API.

/** Tope de INT en SQL Server: un id mayor no existe y no debe llegar al driver. */
const MAX_INT = 2_147_483_647;

export const id = z.coerce.number().int().positive('Id no válido').max(MAX_INT, 'Id no válido');
export const idParams = z.object({ id });

export const paginacion = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

/** Monto en quetzales: positivo y con máximo 2 decimales (no se redondea en silencio). */
export const dinero = z
  .number('Debe ser un número')
  .positive('Debe ser mayor que cero')
  .max(1_000_000_000, 'Monto demasiado grande')
  .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'Máximo 2 decimales');

export interface Pagina<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Arma la respuesta paginada a partir de filas que traen TotalFilas (COUNT(*) OVER()). */
export function paginar<F extends { TotalFilas: number }, T>(
  filas: F[],
  page: number,
  pageSize: number,
  mapear: (fila: F) => T,
): Pagina<T> {
  return { items: filas.map(mapear), page, pageSize, total: filas[0]?.TotalFilas ?? 0 };
}

export const direccionSql = (order: 'asc' | 'desc') => (order === 'asc' ? 'ASC' : 'DESC');
