export type Direccion = "asc" | "desc"

export interface Orden<Campo extends string> {
  sort?: Campo
  order?: Direccion
}

/**
 * Lo que llega en la URL no es confiable: sin un campo y una dirección válidos queda el orden
 * natural del listado, que decide el API.
 */
export function leerOrden<Campo extends string>(
  params: URLSearchParams,
  campos: readonly Campo[]
): Orden<Campo> {
  const sort = params.get("sort") as Campo
  const order = params.get("order")
  return campos.includes(sort) && (order === "asc" || order === "desc")
    ? { sort, order }
    : {}
}

/** El orden y la página dicen cómo ver el listado, no qué contiene. */
export const hayFiltros = (filtros: object) =>
  Object.keys(filtros).some(
    (clave) => !["page", "sort", "order"].includes(clave)
  )

export const soloOrden = <Campo extends string>({
  sort,
  order,
}: Orden<Campo>): Orden<Campo> => (sort && order ? { sort, order } : {})

export function escribirOrden(
  params: URLSearchParams,
  { sort, order }: Orden<string>
) {
  if (sort && order) {
    params.set("sort", sort)
    params.set("order", order)
  }
}

/** Sin orden elegido, la tabla marca el orden inicial del listado, que es el que aplica el API. */
export const ordenMostrado = <Campo extends string>(
  { sort, order }: Orden<Campo>,
  inicial: Required<Orden<Campo>>
): { columna: Campo; direccion: Direccion } =>
  sort && order
    ? { columna: sort, direccion: order }
    : { columna: inicial.sort, direccion: inicial.order }
