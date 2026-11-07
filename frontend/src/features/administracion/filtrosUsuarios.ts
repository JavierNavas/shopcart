import type { ConsultaUsuarios } from "@/api/usuarios"
import { ROLES, type Rol } from "@/auth/roles"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"

export const USUARIOS_POR_PAGINA = 20

const ORDENES = ["creadoEn", "correo", "nombres"] as const
const ORDEN_INICIAL = "creadoEn"
const DIRECCION_INICIAL = "desc"

export type OrdenUsuarios = (typeof ORDENES)[number]
export type DireccionUsuarios = "asc" | "desc"

export interface FiltrosUsuarios {
  q?: string
  rol?: Rol
  activo?: boolean
  sort: OrdenUsuarios
  order: DireccionUsuarios
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosUsuarios(params: URLSearchParams): FiltrosUsuarios {
  const q = params.get("q")?.trim().slice(0, 100)
  const rol = params.get("rol") as Rol
  const activo = params.get("activo")
  const sort = params.get("sort") as OrdenUsuarios
  const order = params.get("order")

  return {
    ...(q ? { q } : {}),
    ...(ROLES.includes(rol) ? { rol } : {}),
    ...(activo === "true" || activo === "false"
      ? { activo: activo === "true" }
      : {}),
    sort: ORDENES.includes(sort) ? sort : ORDEN_INICIAL,
    order: order === "asc" || order === "desc" ? order : DIRECCION_INICIAL,
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosUsuarios({
  q,
  rol,
  activo,
  sort,
  order,
  page,
}: FiltrosUsuarios) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (rol) params.set("rol", rol)
  if (activo !== undefined) params.set("activo", String(activo))
  if (sort !== ORDEN_INICIAL || order !== DIRECCION_INICIAL) {
    params.set("sort", sort)
    params.set("order", order)
  }
  if (page > 1) params.set("page", String(page))
  return params
}

export const aConsultaUsuarios = ({
  q,
  ...resto
}: FiltrosUsuarios): ConsultaUsuarios => ({
  ...resto,
  ...(q ? { busqueda: q } : {}),
  pageSize: USUARIOS_POR_PAGINA,
})
