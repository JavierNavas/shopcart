import { AGRUPACIONES, type Agrupacion, type Periodo } from "@/api/reportes"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import { ANIO_MINIMO, leerFecha, restarDias } from "@/lib/fechasFiltro"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const CARRITOS_POR_PAGINA = 10
export const HORAS_DE_ABANDONO = [24, 48, 72, 168] as const

const AGRUPACION_INICIAL = "DIA"
/** Igual que el API: sin fechas son los últimos 30 días, hoy incluido. */
const DIAS_ANTERIORES = 29
/** El límite de 10 años del API, en días. */
const MAX_DIAS = 3660
const MS_POR_DIA = 24 * 60 * 60 * 1000

const CAMPOS_ORDEN = [
  "ultimaActividadEn",
  "subtotal",
  "cantidadArticulos",
] as const
export type OrdenCarritos = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_CARRITOS: Required<Orden<OrdenCarritos>> = {
  sort: "ultimaActividadEn",
  order: "desc",
}

export interface FiltrosDashboard extends Orden<OrdenCarritos> {
  desde?: string
  hasta?: string
  agrupacion: Agrupacion
  /** Sin este filtro aplica el parámetro `HorasCarritoAbandonado` del sistema. */
  horas?: number
  page: number
}

function leerFechaCompleta(valor: string | null) {
  const fecha = leerFecha(valor)
  return fecha && fecha >= ANIO_MINIMO ? fecha : undefined
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosDashboard(
  params: URLSearchParams
): FiltrosDashboard {
  const desde = leerFechaCompleta(params.get("desde"))
  const hasta = leerFechaCompleta(params.get("hasta"))
  const agrupacion = params.get("agrupacion") as Agrupacion
  const horas = HORAS_DE_ABANDONO.find((h) => String(h) === params.get("horas"))

  return {
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
    agrupacion: AGRUPACIONES.includes(agrupacion)
      ? agrupacion
      : AGRUPACION_INICIAL,
    ...(horas ? { horas } : {}),
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosDashboard({
  desde,
  hasta,
  agrupacion,
  horas,
  page,
  ...orden
}: FiltrosDashboard) {
  const params = new URLSearchParams()
  if (desde) params.set("desde", desde)
  if (hasta) params.set("hasta", hasta)
  if (agrupacion !== AGRUPACION_INICIAL) params.set("agrupacion", agrupacion)
  if (horas) params.set("horas", String(horas))
  escribirOrden(params, orden)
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

/** Se avisa aquí, una vez: el API rechazaría las cinco consultas con el mismo error. */
export function problemaDelPeriodo({ desde, hasta }: Periodo) {
  if (desde > hasta) return "La fecha inicial no puede ser posterior a la final"
  const dias = (Date.parse(hasta) - Date.parse(desde)) / MS_POR_DIA
  return dias > MAX_DIAS ? "El periodo no puede pasar de 10 años" : undefined
}

const DIA = new Intl.DateTimeFormat("es-GT", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
})
const DIA_CON_ANIO = new Intl.DateTimeFormat("es-GT", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
})
const MES = new Intl.DateTimeFormat("es-GT", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
})

function formatoDe(agrupacion: Agrupacion, { desde, hasta }: Periodo) {
  if (agrupacion === "MES") return MES
  return desde.slice(0, 4) === hasta.slice(0, 4) ? DIA : DIA_CON_ANIO
}

/**
 * `periodo` es un día de calendario: se formatea en UTC para que no cambie con la zona del equipo.
 * La primera semana empieza el lunes aunque el rango empiece después: se nombra por lo que abarca.
 */
export function etiquetaPeriodo(
  periodo: string,
  agrupacion: Agrupacion,
  rango: Periodo
) {
  const inicio = periodo < rango.desde ? rango.desde : periodo
  return formatoDe(agrupacion, rango)
    .formatToParts(new Date(`${inicio}T00:00:00Z`))
    .filter(({ type }) => type !== "literal")
    .map(({ value }) => value)
    .join(" ")
}

export function tituloPeriodo(
  periodo: string,
  agrupacion: Agrupacion,
  rango: Periodo
) {
  const etiqueta = etiquetaPeriodo(periodo, agrupacion, rango)
  return agrupacion === "SEMANA" ? `Semana del ${etiqueta}` : etiqueta
}
