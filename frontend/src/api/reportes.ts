import { cliente } from "@/api/cliente"

export const AGRUPACIONES = ["DIA", "SEMANA", "MES"] as const

export type Agrupacion = (typeof AGRUPACIONES)[number]

/** Días de calendario de Guatemala, `AAAA-MM-DD`, ambos incluidos. */
export interface Periodo {
  desde: string
  hasta: string
}

export interface Resumen extends Periodo {
  pedidos: number
  ventasBrutas: number
  devoluciones: number
  ventasNetas: number
  ticketPromedio: number
  unidadesVendidas: number
  pedidosCancelados: number
  carritosAbandonados: number
}

export interface VentaPeriodo {
  periodo: string
  pedidos: number
  ventasBrutas: number
  devoluciones: number
  ventasNetas: number
  ticketPromedio: number
}

export interface VentaCategoria {
  idCategoria: number
  categoria: string
  pedidos: number
  unidades: number
  ventas: number
  porcentaje: number
}

export interface ProductoVendido {
  idProducto: number
  producto: string
  categoria: string
  pedidos: number
  unidades: number
  ventas: number
}

export interface CarritoAbandonado {
  idCarrito: number
  /** `null` es un carrito de invitado. */
  cliente: { idUsuario: number; nombre: string; correo: string } | null
  ultimaActividadEn: string
  horasSinActividad: number
  cantidadArticulos: number
  subtotal: number
}

export interface PaginaCarritos {
  items: CarritoAbandonado[]
  page: number
  pageSize: number
  total: number
}

const RUTA = "/admin/reportes"

export async function obtenerResumen(periodo: Periodo) {
  const { data } = await cliente.get<Resumen>(`${RUTA}/resumen`, {
    params: periodo,
  })
  return data
}

export async function listarVentas(periodo: Periodo, agrupacion: Agrupacion) {
  const { data } = await cliente.get<{ items: VentaPeriodo[] }>(
    `${RUTA}/ventas`,
    { params: { ...periodo, agrupacion } }
  )
  return data.items
}

export async function listarVentasPorCategoria(periodo: Periodo) {
  const { data } = await cliente.get<{ items: VentaCategoria[] }>(
    `${RUTA}/ventas-por-categoria`,
    { params: periodo }
  )
  return data.items
}

export async function listarTopProductos(periodo: Periodo) {
  const { data } = await cliente.get<{ items: ProductoVendido[] }>(
    `${RUTA}/top-productos`,
    { params: { ...periodo, limite: 10 } }
  )
  return data.items
}

export async function listarCarritosAbandonados(
  periodo: Periodo,
  page: number,
  pageSize: number,
  filtros: { horas?: number; sort?: string; order?: string }
) {
  const { data } = await cliente.get<PaginaCarritos>(
    `${RUTA}/carritos-abandonados`,
    { params: { ...periodo, ...filtros, page, pageSize } }
  )
  return data
}
