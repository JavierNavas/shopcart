import { entero, MAX_PAGINA } from "@/features/tienda/filtros"

export const MOVIMIENTOS_POR_PAGINA = 20

export const leerPaginaKardex = (params: URLSearchParams) =>
  entero(params.get("page"), MAX_PAGINA) ?? 1

export const formatearCantidad = (cantidad: number) =>
  cantidad > 0 ? `+${cantidad}` : String(cantidad)
