import {
  ACCIONES_BITACORA,
  MODULOS_BITACORA,
  type AccionBitacora,
  type ConsultaBitacora,
  type ModuloBitacora,
} from "@/api/bitacora"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import {
  inicioDelDia,
  inicioDelDiaSiguiente,
  leerFecha,
} from "@/lib/fechasFiltro"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const REGISTROS_POR_PAGINA = 20

const CAMPOS_ORDEN = ["fecha", "modulo", "accion"] as const
export type OrdenBitacora = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_BITACORA: Required<Orden<OrdenBitacora>> = {
  sort: "fecha",
  order: "desc",
}

export interface FiltrosBitacora extends Orden<OrdenBitacora> {
  modulo?: ModuloBitacora
  accion?: AccionBitacora
  desde?: string
  hasta?: string
  page: number
}

const esModulo = (valor: string | null): valor is ModuloBitacora =>
  MODULOS_BITACORA.includes(valor as ModuloBitacora)

const esAccion = (valor: string | null): valor is AccionBitacora =>
  ACCIONES_BITACORA.includes(valor as AccionBitacora)

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosBitacora(params: URLSearchParams): FiltrosBitacora {
  const modulo = params.get("modulo")
  const accion = params.get("accion")
  const desde = leerFecha(params.get("desde"))
  const hasta = leerFecha(params.get("hasta"))
  const invertido = desde && hasta && hasta < desde

  return {
    ...(esModulo(modulo) ? { modulo } : {}),
    ...(esAccion(accion) ? { accion } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta && !invertido ? { hasta } : {}),
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosBitacora({
  modulo,
  accion,
  desde,
  hasta,
  page,
  ...orden
}: FiltrosBitacora) {
  const params = new URLSearchParams()
  if (modulo) params.set("modulo", modulo)
  if (accion) params.set("accion", accion)
  if (desde) params.set("desde", desde)
  if (hasta) params.set("hasta", hasta)
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}

export function aConsultaBitacora({
  desde,
  hasta,
  ...resto
}: FiltrosBitacora): ConsultaBitacora {
  return {
    ...resto,
    ...(desde ? { desde: inicioDelDia(desde) } : {}),
    ...(hasta ? { hasta: inicioDelDiaSiguiente(hasta) } : {}),
    pageSize: REGISTROS_POR_PAGINA,
  }
}
