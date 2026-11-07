import type { EstadoPedido } from "@/api/pedidos"
import { Badge } from "@/components/ui/badge"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"

interface Props {
  estado: EstadoPedido
}

// El rojo es de marca: entre los estados solo lo lleva el cancelado.
export function InsigniaEstado({ estado }: Props) {
  return (
    <Badge
      data-testid="estado-pedido"
      variant={estado === "Cancelado" ? "destructive" : "secondary"}
    >
      {ETIQUETAS_ESTADO[estado]}
    </Badge>
  )
}
