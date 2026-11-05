import { Loader2 } from "lucide-react"

export function Cargando() {
  return (
    <div
      role="status"
      aria-label="Cargando"
      className="flex justify-center py-12 text-(--azul)"
    >
      <Loader2 className="size-7 animate-spin motion-reduce:animate-none" />
    </div>
  )
}
