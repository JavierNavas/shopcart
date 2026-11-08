import type { ConsultaPedidos, EstadoPedido } from "@/api/pedidos"
import { esEstado } from "@/features/compra/filtrosPedidos"
import { entero, MAX_ID, MAX_PAGINA } from "@/features/tienda/filtros"
import {
  inicioDelDia,
  inicioDelDiaSiguiente,
  leerFecha,
} from "@/lib/fechasFiltro"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const PEDIDOS_POR_PAGINA = 20

const CAMPOS_ORDEN = ["numeroPedido", "total", "creadoEn"] as const
export type OrdenPedidos = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_PEDIDOS: Required<Orden<OrdenPedidos>> = {
  sort: "creadoEn",
  order: "desc",
}

export interface FiltrosOperacion extends Orden<OrdenPedidos> {
  estado?: EstadoPedido
  /** Días de calendario, `AAAA-MM-DD`, tal como los da el campo de fecha. */
  desde?: string
  hasta?: string
  idCliente?: number
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosOperacion(
  params: URLSearchParams
): FiltrosOperacion {
  const estado = params.get("estado")
  const desde = leerFecha(params.get("desde"))
  const hasta = leerFecha(params.get("hasta"))
  const idCliente = entero(params.get("idCliente"), MAX_ID)
  const invertido = desde && hasta && hasta < desde

  return {
    ...(esEstado(estado) ? { estado } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta && !invertido ? { hasta } : {}),
    ...(idCliente ? { idCliente } : {}),
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosOperacion({
  estado,
  desde,
  hasta,
  idCliente,
  page,
  ...orden
}: FiltrosOperacion) {
  const params = new URLSearchParams()
  if (estado) params.set("estado", estado)
  if (desde) params.set("desde", desde)
  if (hasta) params.set("hasta", hasta)
  if (idCliente) params.set("idCliente", String(idCliente))
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}

export function aConsultaPedidos({
  desde,
  hasta,
  ...resto
}: FiltrosOperacion): ConsultaPedidos {
  return {
    ...resto,
    ...(desde ? { desde: inicioDelDia(desde) } : {}),
    ...(hasta ? { hasta: inicioDelDiaSiguiente(hasta) } : {}),
    pageSize: PEDIDOS_POR_PAGINA,
  }
}

export { hayFiltros } from "@/lib/ordenUrl"
