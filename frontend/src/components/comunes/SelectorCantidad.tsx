import { Minus, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  valor: number
  maximo: number
  alCambiar: (cantidad: number) => void
  deshabilitado?: boolean
}

export function SelectorCantidad({
  valor,
  maximo,
  alCambiar,
  deshabilitado = false,
}: Props) {
  return (
    <div role="group" aria-label="Cantidad" className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Una unidad menos"
        disabled={deshabilitado || valor <= 1}
        onClick={() => alCambiar(valor - 1)}
      >
        <Minus />
      </Button>
      <span aria-live="polite" className="w-8 text-center tabular-nums">
        {valor}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Una unidad más"
        disabled={deshabilitado || valor >= maximo}
        onClick={() => alCambiar(valor + 1)}
      >
        <Plus />
      </Button>
    </div>
  )
}
