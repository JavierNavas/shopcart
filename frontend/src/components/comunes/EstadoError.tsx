import { mensajeDeError } from "@/api/errores"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Button } from "@/components/ui/button"

interface Props {
  error: unknown
  reintentar?: () => void
}

export function EstadoError({ error, reintentar }: Props) {
  return (
    <EstadoVacio
      titulo="No se pudo cargar"
      descripcion={mensajeDeError(error)}
      accion={
        reintentar && (
          <Button variant="outline" onClick={reintentar}>
            Reintentar
          </Button>
        )
      }
    />
  )
}
