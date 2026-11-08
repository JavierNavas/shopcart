import { Spinner } from "@/components/ui/spinner"

export function Cargando() {
  return (
    <div className="flex justify-center py-12 text-(--azul)">
      <Spinner
        aria-label="Cargando"
        className="size-7 motion-reduce:animate-none"
      />
    </div>
  )
}
