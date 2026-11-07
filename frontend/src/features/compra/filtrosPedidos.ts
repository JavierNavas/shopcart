import { ESTADOS_PEDIDO, type EstadoPedido } from "@/api/pedidos"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"

export const PEDIDOS_POR_PAGINA = 10

export interface FiltrosPedidos {
  estado?: EstadoPedido
  page: number
}

export const esEstado = (valor: string | null): valor is EstadoPedido =>
  ESTADOS_PEDIDO.includes(valor as EstadoPedido)

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosPedidos(params: URLSearchParams): FiltrosPedidos {
  const estado = params.get("estado")
  return {
    ...(esEstado(estado) ? { estado } : {}),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosPedidos({ estado, page }: FiltrosPedidos) {
  const params = new URLSearchParams()
  if (estado) params.set("estado", estado)
  if (page > 1) params.set("page", String(page))
  return params
}
