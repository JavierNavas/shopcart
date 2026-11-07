import { Alert, AlertDescription } from "@/components/ui/alert"

import { useVerificacionKardex } from "./useInventario"

const MAX_LISTADAS = 5

export function VerificacionKardex() {
  const verificacion = useVerificacionKardex()

  if (verificacion.isError) {
    return (
      <p className="text-sm text-muted-foreground">
        No se pudo verificar el kardex.
      </p>
    )
  }
  if (!verificacion.data) return null

  const { cuadra, diferencias } = verificacion.data
  if (cuadra) {
    return (
      <p className="text-sm text-muted-foreground">
        El kardex cuadra con la existencia de todas las variantes.
      </p>
    )
  }

  const restantes = diferencias.length - MAX_LISTADAS

  return (
    <Alert variant="destructive">
      <AlertDescription>
        <p>El kardex no cuadra con la existencia de estas variantes:</p>
        <ul>
          {diferencias
            .slice(0, MAX_LISTADAS)
            .map(({ idVariante, sku, existenciaFisica, sumaKardex }) => (
              <li key={idVariante}>
                {sku}: física {existenciaFisica}, kardex {sumaKardex}
              </li>
            ))}
          {restantes > 0 && <li>y {restantes} más</li>}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
