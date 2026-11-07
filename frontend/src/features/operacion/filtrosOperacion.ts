import type { ConsultaPedidos, EstadoPedido } from "@/api/pedidos"
import { esEstado } from "@/features/compra/filtrosPedidos"
import { entero, MAX_ID, MAX_PAGINA } from "@/features/tienda/filtros"

export const PEDIDOS_POR_PAGINA = 20

/** Guatemala no cambia de horario: el día de la tienda siempre empieza a esta hora. */
const INICIO_DEL_DIA = "T00:00:00-06:00"

/** Su día siguiente tiene año de cinco cifras, y el API no lo acepta. */
const ULTIMO_DIA = "9999-12-31"

export interface FiltrosOperacion {
  estado?: EstadoPedido
  /** Días de calendario, `AAAA-MM-DD`, tal como los da el campo de fecha. */
  desde?: string
  hasta?: string
  idCliente?: number
  page: number
}

function fecha(valor: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined
  const dia = new Date(`${valor}T00:00:00Z`)
  if (Number.isNaN(dia.getTime()) || valor >= ULTIMO_DIA) return undefined
  return dia.toISOString().startsWith(valor) ? valor : undefined
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosOperacion(
  params: URLSearchParams
): FiltrosOperacion {
  const estado = params.get("estado")
  const desde = fecha(params.get("desde"))
  const hasta = fecha(params.get("hasta"))
  const idCliente = entero(params.get("idCliente"), MAX_ID)
  const invertido = desde && hasta && hasta < desde

  return {
    ...(esEstado(estado) ? { estado } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta && !invertido ? { hasta } : {}),
    ...(idCliente ? { idCliente } : {}),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosOperacion({
  estado,
  desde,
  hasta,
  idCliente,
  page,
}: FiltrosOperacion) {
  const params = new URLSearchParams()
  if (estado) params.set("estado", estado)
  if (desde) params.set("desde", desde)
  if (hasta) params.set("hasta", hasta)
  if (idCliente) params.set("idCliente", String(idCliente))
  if (page > 1) params.set("page", String(page))
  return params
}

function diaSiguiente(dia: string) {
  const siguiente = new Date(`${dia}T00:00:00Z`)
  siguiente.setUTCDate(siguiente.getUTCDate() + 1)
  return siguiente.toISOString().slice(0, 10)
}

/** El API excluye `hasta`; quien filtra espera que el último día cuente. */
export function aConsultaPedidos({
  desde,
  hasta,
  ...resto
}: FiltrosOperacion): ConsultaPedidos {
  return {
    ...resto,
    ...(desde ? { desde: desde + INICIO_DEL_DIA } : {}),
    ...(hasta ? { hasta: diaSiguiente(hasta) + INICIO_DEL_DIA } : {}),
    pageSize: PEDIDOS_POR_PAGINA,
  }
}

export const hayFiltros = (filtros: FiltrosOperacion) =>
  Object.keys(filtros).some((clave) => clave !== "page")
