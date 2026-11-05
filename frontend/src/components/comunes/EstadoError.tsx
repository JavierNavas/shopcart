import { mensajeDeError } from "@/api/errores"
import { Button } from "@/components/ui/button"

interface Props {
  error: unknown
  reintentar?: () => void
}

export function EstadoError({ error, reintentar }: Props) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-heading text-xl font-bold">No se pudo cargar</p>
      <p className="mt-1 text-muted-foreground">{mensajeDeError(error)}</p>
      {reintentar && (
        <Button variant="outline" className="mt-4" onClick={reintentar}>
          Reintentar
        </Button>
      )}
    </div>
  )
}
