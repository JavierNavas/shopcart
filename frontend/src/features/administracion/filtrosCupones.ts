import type { ConsultaCupones } from "@/api/cupones"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"

export const CUPONES_POR_PAGINA = 20

export interface FiltrosCupones {
  q?: string
  activo?: boolean
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosCupones(params: URLSearchParams): FiltrosCupones {
  const q = params.get("q")?.trim().slice(0, 100)
  const activo = params.get("activo")

  return {
    ...(q ? { q } : {}),
    ...(activo === "true" || activo === "false"
      ? { activo: activo === "true" }
      : {}),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosCupones({ q, activo, page }: FiltrosCupones) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (activo !== undefined) params.set("activo", String(activo))
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaCupones = (filtros: FiltrosCupones): ConsultaCupones => ({
  ...filtros,
  pageSize: CUPONES_POR_PAGINA,
})
