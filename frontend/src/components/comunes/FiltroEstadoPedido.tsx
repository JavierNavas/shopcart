import { ESTADOS_PEDIDO, type EstadoPedido } from "@/api/pedidos"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"

import { FiltroOpciones } from "./FiltroOpciones"

const OPCIONES = ESTADOS_PEDIDO.map((estado) => ({
  value: estado,
  label: ETIQUETAS_ESTADO[estado],
}))

interface Props {
  estado?: EstadoPedido
  alCambiar: (estado: EstadoPedido | undefined) => void
}

export const FiltroEstadoPedido = ({ estado, alCambiar }: Props) => (
  <FiltroOpciones
    etiqueta="Filtrar por estado"
    todos="Todos los estados"
    opciones={OPCIONES}
    valor={estado}
    alCambiar={alCambiar}
  />
)
