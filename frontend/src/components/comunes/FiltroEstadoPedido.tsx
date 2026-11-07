import { ESTADOS_PEDIDO, type EstadoPedido } from "@/api/pedidos"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"

const TODOS = "todos"

const OPCIONES = [
  { value: TODOS, label: "Todos los estados" },
  ...ESTADOS_PEDIDO.map((estado) => ({
    value: estado,
    label: ETIQUETAS_ESTADO[estado],
  })),
]

interface Props {
  estado?: EstadoPedido
  alCambiar: (estado: EstadoPedido | undefined) => void
}

export function FiltroEstadoPedido({ estado, alCambiar }: Props) {
  return (
    <Select
      items={OPCIONES}
      value={estado ?? TODOS}
      onValueChange={(valor: string | null) => {
        if (!valor) return
        alCambiar(valor === TODOS ? undefined : (valor as EstadoPedido))
      }}
    >
      <SelectTrigger aria-label="Filtrar por estado" className="w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {OPCIONES.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
