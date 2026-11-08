import type { ConsultaUsuarios } from "@/api/usuarios"
import { ROLES, type Rol } from "@/auth/roles"
import { entero, MAX_PAGINA } from "@/features/tienda/filtros"
import { escribirOrden, leerOrden, type Orden } from "@/lib/ordenUrl"

export const USUARIOS_POR_PAGINA = 20

const CAMPOS_ORDEN = ["creadoEn", "correo", "nombres"] as const
export type OrdenUsuarios = (typeof CAMPOS_ORDEN)[number]

/** Orden que aplica el API cuando la URL no trae uno. */
export const ORDEN_INICIAL_USUARIOS: Required<Orden<OrdenUsuarios>> = {
  sort: "creadoEn",
  order: "desc",
}

export interface FiltrosUsuarios extends Orden<OrdenUsuarios> {
  q?: string
  rol?: Rol
  activo?: boolean
  page: number
}

/** Lo que llega en la URL no es confiable: un valor inválido se ignora. */
export function leerFiltrosUsuarios(params: URLSearchParams): FiltrosUsuarios {
  const q = params.get("q")?.trim().slice(0, 100)
  const rol = params.get("rol") as Rol
  const activo = params.get("activo")

  return {
    ...(q ? { q } : {}),
    ...(ROLES.includes(rol) ? { rol } : {}),
    ...(activo === "true" || activo === "false"
      ? { activo: activo === "true" }
      : {}),
    ...leerOrden(params, CAMPOS_ORDEN),
    page: entero(params.get("page"), MAX_PAGINA) ?? 1,
  }
}

export function escribirFiltrosUsuarios({
  q,
  rol,
  activo,
  page,
  ...orden
}: FiltrosUsuarios) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (rol) params.set("rol", rol)
  if (activo !== undefined) params.set("activo", String(activo))
  escribirOrden(params, orden)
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
