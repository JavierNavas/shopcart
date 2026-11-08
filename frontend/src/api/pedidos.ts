import { cliente } from "@/api/cliente"
import type { DatosDireccion } from "@/api/direcciones"

export const ESTADOS_PEDIDO = [
  "PendientePago",
  "Pagado",
  "EnPreparacion",
  "Despachado",
  "Entregado",
  "Cancelado",
  "DevueltoParcial",
  "Devuelto",
] as const

export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number]

export interface ClienteDePedido {
  idUsuario: number
  nombre: string
  correo: string
}

export interface PedidoEnLista {
  idPedido: number
  numeroPedido: string
  estado: EstadoPedido
  total: number
  cantidadArticulos: number
  creadoEn: string
  cliente: ClienteDePedido
}

export interface LineaPedido {
  idPedidoDetalle: number
  idVariante: number
  sku: string
  nombreProducto: string
  descripcionVariante: string
  cantidad: number
  precioUnitario: number
  descuentoLinea: number
  totalLinea: number
  cantidadDevuelta: number
}

export interface Pedido {
  idPedido: number
  numeroPedido: string
  estado: EstadoPedido
  creadoEn: string
  cupon: string | null
  direccion: DatosDireccion
  lineas: LineaPedido[]
  resumen: {
    subtotal: number
    descuento: number
    costoEnvio: number
    total: number
    iva: number
  }
}

export interface CambioDeEstado {
  estadoAnterior: EstadoPedido | null
  estadoNuevo: EstadoPedido
  usuario: { idUsuario: number; nombre: string; rol: string } | null
  comentario: string | null
  fecha: string
}

export interface Devolucion {
  idDevolucion: number
  motivo: string
  montoReintegro: number
  creadoEn: string
  lineas: {
    idPedidoDetalle: number
    cantidad: number
    montoReintegro: number
  }[]
}

export interface PedidoDetalle extends Pedido {
  cliente: ClienteDePedido
  historial: CambioDeEstado[]
  devoluciones: Devolucion[]
}

export interface DatosDevolucion {
  motivo: string
  lineas: { idPedidoDetalle: number; cantidad: number }[]
}

export interface ConsultaPedidos {
  page: number
  pageSize: number
  estado?: EstadoPedido
  idCliente?: number
  /** ISO 8601 con zona. `desde` se incluye y `hasta` se excluye. */
  desde?: string
  hasta?: string
  sort?: string
  order?: string
}

export interface PaginaPedidos {
  items: PedidoEnLista[]
  page: number
  pageSize: number
  total: number
}

export async function listarPedidos(consulta: ConsultaPedidos) {
  const { data } = await cliente.get<PaginaPedidos>("/pedidos", {
    params: consulta,
  })
  return data
}

export async function obtenerPedido(idPedido: number) {
  const { data } = await cliente.get<{ pedido: PedidoDetalle }>(
    `/pedidos/${idPedido}`
  )
  return data.pedido
}

export async function cambiarEstadoPedido(
  idPedido: number,
  estado: EstadoPedido,
  comentario?: string
) {
  const { data } = await cliente.post<{ pedido: PedidoDetalle }>(
    `/pedidos/${idPedido}/estado`,
    { estado, comentario }
  )
  return data.pedido
}

export async function registrarDevolucion(
  idPedido: number,
  datos: DatosDevolucion
) {
  const { data } = await cliente.post<{ pedido: PedidoDetalle }>(
    `/pedidos/${idPedido}/devoluciones`,
    datos
  )
  return data.pedido
}

export const cancelarPedido = (idPedido: number) =>
  cambiarEstadoPedido(idPedido, "Cancelado")
