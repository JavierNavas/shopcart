import type { EstadoPedido } from "@/api/pedidos"

/** Los mismos nombres que `EstadosPedido` en la base. */
export const ETIQUETAS_ESTADO: Record<EstadoPedido, string> = {
  PendientePago: "Pendiente de pago",
  Pagado: "Pagado",
  EnPreparacion: "En preparación",
  Despachado: "Despachado",
  Entregado: "Entregado",
  Cancelado: "Cancelado",
  DevueltoParcial: "Devuelto parcialmente",
  Devuelto: "Devuelto",
}

/** Solo para ocultar el botón: quien decide es la tabla `TransicionPedidoRoles`. */
export const clientePuedeCancelar = (estado: EstadoPedido) =>
  estado === "PendientePago" || estado === "Pagado"
