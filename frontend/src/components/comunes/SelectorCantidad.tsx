import { Minus, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  /** Con varias líneas, el lector de pantalla debe decir cuál cambia cada botón. */
  producto: string
  valor: number
  maximo: number
  alCambiar: (cantidad: number) => void
  deshabilitado?: boolean
}

export function SelectorCantidad({
  producto,
  valor,
  maximo,
  alCambiar,
  deshabilitado = false,
}: Props) {
  return (
    <div
      role="group"
      aria-label={`Cantidad de ${producto}`}
      className="flex items-center gap-1"
    >
      <Button
        variant="outline"
        size="icon"
        aria-label={`Una unidad menos de ${producto}`}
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
        aria-label={`Una unidad más de ${producto}`}
        disabled={deshabilitado || valor >= maximo}
        onClick={() => alCambiar(valor + 1)}
      >
        <Plus />
      </Button>
    </div>
  )
}
