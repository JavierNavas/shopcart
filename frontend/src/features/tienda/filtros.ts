import type { ConsultaProductos } from "@/api/catalogo"

export const PRODUCTOS_POR_PAGINA = 12

export const ORDENES = [
  { value: "nombre-asc", label: "Nombre A-Z", sort: "nombre", order: "asc" },
  { value: "precio-asc", label: "Menor precio", sort: "precio", order: "asc" },
  {
    value: "precio-desc",
    label: "Mayor precio",
    sort: "precio",
    order: "desc",
  },
  {
    value: "recientes-desc",
    label: "Más recientes",
    sort: "recientes",
    order: "desc",
  },
] as const

export type Orden = (typeof ORDENES)[number]["value"]

export interface FiltrosCatalogo {
  q?: string
  categoria?: number
  precioMin?: number
  precioMax?: number
  disponibles: boolean
  orden: Orden
  page: number
}

const ORDEN_INICIAL: Orden = "nombre-asc"
const MAX_TEXTO = 100
export const MAX_PAGINA = 1_000_000
export const MAX_ID = 2_147_483_647
export const MAX_PRECIO = 1_000_000_000

export function entero(valor: string | null | undefined, maximo: number) {
  if (!valor || !/^[1-9]\d*$/.test(valor)) return undefined
  const numero = Number(valor)
  return numero <= maximo ? numero : undefined
}

function precio(valor: string | null) {
  if (!valor) return undefined
  const numero = Number(valor)
  return Number.isFinite(numero) && numero >= 0 && numero <= MAX_PRECIO
    ? numero
    : undefined
}

const esOrden = (valor: string | null): valor is Orden =>
  ORDENES.some((orden) => orden.value === valor)

/** La URL la puede escribir cualquiera: lo que no sea válido se ignora. */
export function leerFiltros(params: URLSearchParams): FiltrosCatalogo {
  const q = params.get("q")?.trim().slice(0, MAX_TEXTO)
  const categoria = entero(params.get("categoria"), MAX_ID)
  const precioMin = precio(params.get("precioMin"))
  const precioMax = precio(params.get("precioMax"))
  const orden = params.get("orden")
  const invertido =
    precioMin !== undefined && precioMax !== undefined && precioMax < precioMin

  return {
    ...(q && { q }),
    ...(categoria !== undefined && { categoria }),
    ...(precioMin !== undefined && { precioMin }),
    ...(precioMax !== undefined && !invertido && { precioMax }),
    disponibles: params.get("disponibles") === "1",
    orden: esOrden(orden) ? orden : ORDEN_INICIAL,
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltros(filtros: FiltrosCatalogo): URLSearchParams {
  const params = new URLSearchParams()
  if (filtros.q) params.set("q", filtros.q)
  if (filtros.categoria !== undefined) {
    params.set("categoria", String(filtros.categoria))
  }
  if (filtros.precioMin !== undefined) {
    params.set("precioMin", String(filtros.precioMin))
  }
  if (filtros.precioMax !== undefined) {
    params.set("precioMax", String(filtros.precioMax))
  }
  if (filtros.disponibles) params.set("disponibles", "1")
  if (filtros.orden !== ORDEN_INICIAL) params.set("orden", filtros.orden)
  if (filtros.page > 1) params.set("page", String(filtros.page))
  return params
}

export function aConsulta(filtros: FiltrosCatalogo): ConsultaProductos {
  const { orden, disponibles, ...resto } = filtros
  const { sort, order } = ORDENES.find(({ value }) => value === orden)!
  return {
    ...resto,
    ...(disponibles && { disponibles }),
    pageSize: PRODUCTOS_POR_PAGINA,
    sort,
    order,
  }
}
