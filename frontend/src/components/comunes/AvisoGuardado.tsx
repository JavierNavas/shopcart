import { codigoDeError } from "@/api/errores"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export const esEdicionDesactualizada = (error: unknown) =>
  codigoDeError(error) === "EDICION_DESACTUALIZADA"

interface Props {
  mensaje?: string
  desactualizado: boolean
  alCargarReciente: () => void
}

/** Error general de un formulario. Si otra persona guardó antes, ofrece partir de lo vigente. */
export function AvisoGuardado({
  mensaje,
  desactualizado,
  alCargarReciente,
}: Props) {
  if (!mensaje) return null

  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-col items-start gap-2">
        {mensaje}
        {desactualizado && (
          <Button type="button" variant="outline" onClick={alCargarReciente}>
            Cargar lo más reciente
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}
