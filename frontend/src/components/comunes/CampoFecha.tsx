import { useState } from "react"

import { Campo } from "@/components/comunes/Campo"
import { ANIO_MINIMO } from "@/lib/fechasFiltro"

interface Props {
  etiqueta: string
  valor?: string
  minimo?: string
  maximo?: string
  alCambiar: (valor: string | undefined) => void
}

export function CampoFecha({
  etiqueta,
  valor,
  minimo,
  maximo,
  alCambiar,
}: Props) {
  const [texto, setTexto] = useState(valor ?? "")
  const [anterior, setAnterior] = useState(valor)
  if (valor !== anterior) {
    setAnterior(valor)
    setTexto(valor ?? "")
  }

  return (
    <div className="w-40">
      <Campo
        etiqueta={etiqueta}
        type="date"
        value={texto}
        min={minimo}
        max={maximo}
        onBlur={() => setTexto(valor ?? "")}
        onChange={(evento) => {
          const nuevo = evento.target.value
          setTexto(nuevo)
          if (!nuevo || nuevo >= ANIO_MINIMO) alCambiar(nuevo || undefined)
        }}
      />
    </div>
  )
}
