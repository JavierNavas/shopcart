import { cliente } from "@/api/cliente"

const BASE = "/inventario"

export interface ExistenciaVariante {
  idVariante: number
  idProducto: number
  producto: string
  activa: boolean
  productoActivo: boolean
  sku: string
  existenciaFisica: number
  existenciaReservada: number
  existenciaDisponible: number
}

export interface PaginaExistencias {
  items: ExistenciaVariante[]
  page: number
  pageSize: number
  total: number
}

export interface ConsultaExistencias {
  busqueda?: string
  soloAgotados: boolean
  idVariante?: number
  sort?: string
  order?: string
  page: number
  pageSize: number
}

export async function listarExistencias(consulta: ConsultaExistencias) {
  const { data } = await cliente.get<PaginaExistencias>(`${BASE}/existencias`, {
    params: consulta,
  })
  return data
}

export interface DatosMovimiento {
  cantidad: number
  motivo?: string
}

export type TipoMovimiento = "entrada" | "ajuste"

const RUTAS: Record<TipoMovimiento, string> = {
  entrada: "entradas",
  ajuste: "ajustes",
}

export async function registrarMovimiento(
  tipo: TipoMovimiento,
  idVariante: number,
  datos: DatosMovimiento
) {
  const { data } = await cliente.post<{ existencia: ExistenciaVariante }>(
    `${BASE}/variantes/${idVariante}/${RUTAS[tipo]}`,
    datos
  )
  return data.existencia
}

export interface MovimientoKardex {
  idKardex: number
  fecha: string
  tipo: string
  nombreTipo: string
  cantidad: number
  existenciaAnterior: number
  existenciaResultante: number
  motivo: string | null
  idUsuario: number | null
  usuario: string | null
  idPedido: number | null
  idDevolucion: number | null
}

export interface PaginaKardex {
  items: MovimientoKardex[]
  page: number
  pageSize: number
  total: number
}

export async function listarKardex(
  idVariante: number,
  page: number,
  pageSize: number
) {
  const { data } = await cliente.get<PaginaKardex>(
    `${BASE}/variantes/${idVariante}/kardex`,
    { params: { page, pageSize } }
  )
  return data
}

export interface DiferenciaKardex {
  idVariante: number
  sku: string
  existenciaFisica: number
  sumaKardex: number
}

export async function verificarKardex() {
  const { data } = await cliente.get<{
    cuadra: boolean
    diferencias: DiferenciaKardex[]
  }>(`${BASE}/verificacion`)
  return data
}
