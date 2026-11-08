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

const SIGUIENTE: Partial<Record<EstadoPedido, EstadoPedido>> = {
  Pagado: "EnPreparacion",
  EnPreparacion: "Despachado",
  Despachado: "Entregado",
}

/** Como las de abajo, solo decide qué botón mostrar: la base rechaza cualquier otro cambio. */
export const siguienteEstado = (estado: EstadoPedido) => SIGUIENTE[estado]

export const operadorPuedeCancelar = (estado: EstadoPedido) =>
  estado === "Pagado" || estado === "EnPreparacion"

export const admiteDevolucion = (estado: EstadoPedido) =>
  estado === "Entregado" || estado === "DevueltoParcial"
