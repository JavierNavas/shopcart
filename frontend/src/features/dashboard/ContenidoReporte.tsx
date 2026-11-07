import type { ReactNode } from "react"

import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

interface Props<T> {
  consulta: {
    data?: T
    error: unknown
    isError: boolean
    refetch: () => unknown
  }
  cargando?: ReactNode
  children: (datos: T) => ReactNode
}

/** Si falla una recarga, los datos que ya estaban valen más que un error, pero hay que decirlo. */
export function ContenidoReporte<T>({
  consulta: { data, error, isError, refetch },
  cargando = <Cargando />,
  children,
}: Props<T>) {
  if (data === undefined) {
    return isError ? (
      <EstadoError error={error} reintentar={() => void refetch()} />
    ) : (
      cargando
    )
  }

  return (
    <>
      {isError && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            No se pudo actualizar: estos datos pueden estar atrasados.
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {children(data)}
    </>
  )
}
