import { cliente } from "@/api/cliente"

export const TIPOS_CUPON = ["PORCENTAJE", "MONTO"] as const

export type TipoCupon = (typeof TIPOS_CUPON)[number]
export type EstadoCupon =
  "VIGENTE" | "PROGRAMADO" | "VENCIDO" | "AGOTADO" | "INACTIVO"

export interface Cupon {
  idCupon: number
  codigo: string
  descripcion: string | null
  tipo: TipoCupon
  valor: number
  vigenteDesde: string
  vigenteHasta: string
  montoMinimo: number
  limiteTotal: number | null
  limitePorCliente: number | null
  usosActuales: number
  idCategoria: number | null
  nombreCategoria: string | null
  activo: boolean
  estado: EstadoCupon
  versionEdicion: number
  creadoEn: string
}

export interface ConsultaCupones {
  q?: string
  activo?: boolean
  sort?: string
  order?: string
  page: number
  pageSize: number
}

export interface PaginaCupones {
  items: Cupon[]
  page: number
  pageSize: number
  total: number
}

/** El API ignora `activo` al crear y `codigo` al actualizar. */
export interface DatosCupon {
  codigo: string
  descripcion: string | null
  tipo: TipoCupon
  valor: number
  vigenteDesde: string
  vigenteHasta: string
  montoMinimo: number
  limiteTotal: number | null
  limitePorCliente: number | null
  idCategoria: number | null
  activo: boolean
}

export async function listarCupones(consulta: ConsultaCupones) {
  const { data } = await cliente.get<PaginaCupones>("/admin/cupones", {
    params: consulta,
  })
  return data
}

export async function crearCupon(datos: DatosCupon) {
  const { data } = await cliente.post<{ cupon: Cupon }>("/admin/cupones", datos)
  return data.cupon
}

export async function actualizarCupon(
  idCupon: number,
  datos: DatosCupon & { versionEdicion: number }
) {
  const { data } = await cliente.put<{ cupon: Cupon }>(
    `/admin/cupones/${idCupon}`,
    datos
  )
  return data.cupon
}

export async function eliminarCupon(idCupon: number) {
  const { data } = await cliente.delete<{
    accion: "ELIMINADO" | "DESACTIVADO"
  }>(`/admin/cupones/${idCupon}`)
  return data.accion
}
