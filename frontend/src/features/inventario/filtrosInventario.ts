import type { ConsultaExistencias } from "@/api/inventario"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"

export const VARIANTES_POR_PAGINA = 20

const MAX_TEXTO = 100

export interface FiltrosInventario {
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
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosInventario({
  q,
  soloAgotados,
  page,
}: FiltrosInventario) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (soloAgotados) params.set("agotados", "1")
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaExistencias = ({
  q,
  soloAgotados,
  page,
}: FiltrosInventario): ConsultaExistencias => ({
  ...(q && { busqueda: q }),
  soloAgotados,
  page,
  pageSize: VARIANTES_POR_PAGINA,
})
