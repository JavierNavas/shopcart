import { cliente } from "@/api/cliente"

export const MODULOS_BITACORA = [
  "Usuarios",
  "Catalogo",
  "Inventario",
  "Cupones",
  "Pedidos",
] as const

export const ACCIONES_BITACORA = [
  "CREAR",
  "MODIFICAR",
  "DESACTIVAR",
  "REACTIVAR",
  "CAMBIAR_ESTADO",
  "ELIMINAR",
] as const

export type ModuloBitacora = (typeof MODULOS_BITACORA)[number]
export type AccionBitacora = (typeof ACCIONES_BITACORA)[number]

export interface RegistroBitacora {
  idBitacora: number
  modulo: ModuloBitacora
  entidad: string
  idEntidad: number
  accion: AccionBitacora
  valorAnterior: unknown
  valorNuevo: unknown
  /** `null`: lo hizo el sistema. */
  usuario: {
    idUsuario: number
    nombre: string
    correo: string
    rol: string
  } | null
  fecha: string
}

export interface ConsultaBitacora {
  modulo?: ModuloBitacora
  accion?: AccionBitacora
  /** ISO 8601 con zona. `desde` se incluye y `hasta` se excluye. */
  desde?: string
  hasta?: string
  sort?: string
  order?: string
  page: number
  pageSize: number
}

export interface PaginaBitacora {
  items: RegistroBitacora[]
  page: number
  pageSize: number
  total: number
}

export async function listarBitacora(consulta: ConsultaBitacora) {
  const { data } = await cliente.get<PaginaBitacora>("/admin/bitacora", {
    params: consulta,
  })
  return data
}
