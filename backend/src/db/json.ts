// Los procedimientos devuelven listas y objetos anidados como columnas JSON (FOR JSON PATH).
// Aquí se leen; el servicio de cada módulo declara la forma y la convierte al formato del API.

/** Columna con una lista JSON; NULL (sin filas) es una lista vacía. */
export const leerLista = <T>(valor: string | null): T[] => (valor ? (JSON.parse(valor) as T[]) : []);

/** Columna con un objeto JSON (FOR JSON PATH, WITHOUT_ARRAY_WRAPPER). */
export const leerObjeto = <T>(valor: string): T => JSON.parse(valor) as T;

/** Atributos de una variante tal como los arma la BD (`[{ Atributo, Valor }]`) → `{ Talla: 'M' }`. */
export const atributosComoObjeto = (lista: { Atributo: string; Valor: string }[] | null | undefined) =>
  Object.fromEntries((lista ?? []).map((a) => [a.Atributo, a.Valor]));
