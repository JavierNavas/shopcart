import type { ConsultaProductos } from "@/api/catalogo"
import { entero, MAX_ID, MAX_PAGINA } from "@/features/tienda/filtros"

export const PRODUCTOS_POR_PAGINA = 20

const MAX_TEXTO = 100
const ORDENES = ["nombre", "precio", "recientes"] as const
const SENTIDOS = ["asc", "desc"] as const

export type FiltrosProductos = Pick<
  ConsultaProductos,
  "q" | "categoria" | "sort" | "order" | "page"
>

const incluye = <T extends string>(lista: readonly T[], valor: string | null) =>
  lista.includes(valor as T)

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosProductos(
  params: URLSearchParams
): FiltrosProductos {
  const q = params.get("q")?.trim().slice(0, MAX_TEXTO)
  const categoria = entero(params.get("categoria"), MAX_ID)
  const sort = params.get("sort")
  const order = params.get("order")

  return {
    ...(q && { q }),
    ...(categoria !== undefined && { categoria }),
    sort: incluye(ORDENES, sort)
      ? (sort as FiltrosProductos["sort"])
      : "nombre",
    order: incluye(SENTIDOS, order)
      ? (order as FiltrosProductos["order"])
      : "asc",
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosProductos({
  q,
  categoria,
  sort,
  order,
  page,
}: FiltrosProductos) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (categoria !== undefined) params.set("categoria", String(categoria))
  if (sort !== "nombre") params.set("sort", sort)
  if (order !== "asc") params.set("order", order)
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaProductos = (filtros: FiltrosProductos) => ({
  ...filtros,
  pageSize: PRODUCTOS_POR_PAGINA,
})
