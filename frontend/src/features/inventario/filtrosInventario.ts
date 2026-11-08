import type { ConsultaExistencias } from "@/api/inventario"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const VARIANTES_POR_PAGINA = 20

const MAX_TEXTO = 100

const CAMPOS_ORDEN = ["producto", "existenciaDisponible"] as const
export type OrdenInventario = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_INVENTARIO: Required<Orden<OrdenInventario>> = {
  sort: "existenciaDisponible",
  order: "asc",
}

export interface FiltrosInventario extends Orden<OrdenInventario> {
  q?: string
  soloAgotados: boolean
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosInventario(
  params: URLSearchParams
): FiltrosInventario {
  const q = params.get("q")?.trim().slice(0, MAX_TEXTO)

  return {
    ...(q && { q }),
    soloAgotados: params.get("agotados") === "1",
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosInventario({
  q,
  soloAgotados,
  page,
  ...orden
}: FiltrosInventario) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (soloAgotados) params.set("agotados", "1")
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaExistencias = ({
  q,
  soloAgotados,
  page,
  ...orden
}: FiltrosInventario): ConsultaExistencias => ({
  ...(q && { busqueda: q }),
  soloAgotados,
  ...orden,
  page,
  pageSize: VARIANTES_POR_PAGINA,
})
