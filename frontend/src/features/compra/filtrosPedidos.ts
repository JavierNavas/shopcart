import { ESTADOS_PEDIDO, type EstadoPedido } from "@/api/pedidos"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const PEDIDOS_POR_PAGINA = 10

const CAMPOS_ORDEN = ["numeroPedido", "total", "creadoEn"] as const
export type OrdenMisPedidos = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_MIS_PEDIDOS: Required<Orden<OrdenMisPedidos>> = {
  sort: "creadoEn",
  order: "desc",
}

export interface FiltrosPedidos extends Orden<OrdenMisPedidos> {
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
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosPedidos({
  estado,
  page,
  ...orden
}: FiltrosPedidos) {
  const params = new URLSearchParams()
  if (estado) params.set("estado", estado)
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}
