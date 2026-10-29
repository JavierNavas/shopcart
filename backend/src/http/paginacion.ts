// Paginación y orden de los listados: los procedimientos reciben página, tamaño y dirección del orden.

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
