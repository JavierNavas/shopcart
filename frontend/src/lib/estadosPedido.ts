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
