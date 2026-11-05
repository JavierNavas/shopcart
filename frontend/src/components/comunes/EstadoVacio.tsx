import type { ReactNode } from "react"

interface Props {
  titulo: string
  descripcion?: string
  accion?: ReactNode
}

export function EstadoVacio({ titulo, descripcion, accion }: Props) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-heading text-xl font-bold">{titulo}</p>
      {descripcion && (
        <p className="mt-1 text-muted-foreground">{descripcion}</p>
      )}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  )
}
