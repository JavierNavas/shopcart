import { AGRUPACIONES, type Agrupacion, type Periodo } from "@/api/reportes"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import { leerFecha, restarDias } from "@/lib/fechasFiltro"

export const CARRITOS_POR_PAGINA = 10

const AGRUPACION_INICIAL = "DIA"
/** Igual que el API: sin fechas son los últimos 30 días, hoy incluido. */
const DIAS_ANTERIORES = 29

export interface FiltrosDashboard {
  desde?: string
  hasta?: string
  agrupacion: Agrupacion
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosDashboard(
  params: URLSearchParams
): FiltrosDashboard {
  const desde = leerFecha(params.get("desde"))
  const hasta = leerFecha(params.get("hasta"))
  const agrupacion = params.get("agrupacion") as Agrupacion
  const invertido = desde && hasta && hasta < desde

  return {
    ...(desde ? { desde } : {}),
    ...(hasta && !invertido ? { hasta } : {}),
    agrupacion: AGRUPACIONES.includes(agrupacion)
      ? agrupacion
      : AGRUPACION_INICIAL,
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosDashboard({
  desde,
  hasta,
  agrupacion,
  page,
}: FiltrosDashboard) {
  const params = new URLSearchParams()
  if (desde) params.set("desde", desde)
  if (hasta) params.set("hasta", hasta)
  if (agrupacion !== AGRUPACION_INICIAL) params.set("agrupacion", agrupacion)
  if (page > 1) params.set("page", String(page))
  return params
}

/**
 * Siempre explícito: sin fechas, el API da 30 días en los reportes pero todo el historial en los
 * carritos, y el total del resumen no coincidiría con la lista.
 */
export function periodoDe(
  { desde, hasta }: FiltrosDashboard,
  hoy: string
): Periodo {
  const fin = hasta ?? (desde && desde > hoy ? desde : hoy)
  return { desde: desde ?? restarDias(fin, DIAS_ANTERIORES), hasta: fin }
}

const DIA = new Intl.DateTimeFormat("es-GT", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
})
const MES = new Intl.DateTimeFormat("es-GT", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
})

/** `periodo` es un día de calendario: se formatea en UTC para que no cambie con la zona del equipo. */
export function etiquetaPeriodo(periodo: string, agrupacion: Agrupacion) {
  const fecha = new Date(`${periodo}T00:00:00Z`)
  const partes = (agrupacion === "MES" ? MES : DIA).formatToParts(fecha)
  return partes
    .filter(({ type }) => type !== "literal")
    .map(({ value }) => value)
    .join(" ")
}
