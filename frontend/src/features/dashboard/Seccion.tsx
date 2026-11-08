import { useId, type ReactNode } from "react"

interface Props {
  titulo: string
  accion?: ReactNode
  children: ReactNode
}

export function Seccion({ titulo, accion, children }: Props) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-3 rounded-xl border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="font-heading text-lg font-bold">
          {titulo}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  )
}
