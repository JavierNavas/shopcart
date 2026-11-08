import type { ConsultaProductos } from "@/api/catalogo"
import { entero, MAX_ID, MAX_PAGINA } from "@/features/tienda/filtros"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const PRODUCTOS_POR_PAGINA = 20

const MAX_TEXTO = 100
const CAMPOS_ORDEN = ["nombre", "precio", "recientes"] as const
export type OrdenProductos = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_PRODUCTOS: Required<Orden<OrdenProductos>> = {
  sort: "nombre",
  order: "asc",
}

export interface FiltrosProductos
  extends
    Pick<ConsultaProductos, "q" | "categoria" | "page">,
    Orden<OrdenProductos> {}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosProductos(
  params: URLSearchParams
): FiltrosProductos {
  const q = params.get("q")?.trim().slice(0, MAX_TEXTO)
  const categoria = entero(params.get("categoria"), MAX_ID)

  return {
    ...(q && { q }),
    ...(categoria !== undefined && { categoria }),
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosProductos({
  q,
  categoria,
  page,
  ...orden
}: FiltrosProductos) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (categoria !== undefined) params.set("categoria", String(categoria))
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaProductos = (filtros: FiltrosProductos) => ({
  ...filtros,
  pageSize: PRODUCTOS_POR_PAGINA,
})
