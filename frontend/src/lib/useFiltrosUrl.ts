import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { escribirOrden, type Orden } from "./ordenUrl"

/**
 * Los filtros viven en la URL: sobreviven a recargar y al botón atrás. Cambiar uno cambia los
 * resultados, por eso vuelve a la primera página salvo que el cambio sea la página misma.
 */
export function useFiltrosUrl<Filtros extends Orden<string> & { page: number }>(
  leer: (params: URLSearchParams) => Filtros,
  escribir: (filtros: Filtros) => URLSearchParams
) {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leer(params), [leer, params])

  return {
    filtros,
    cambiar: (cambios: Partial<Filtros>) =>
      setParams(escribir({ ...filtros, page: 1, ...cambios })),
    /** El orden no es un filtro: se conserva. Releer da filtros completos y válidos. */
    limpiar: () => {
      const soloElOrden = new URLSearchParams()
      escribirOrden(soloElOrden, filtros)
      setParams(escribir(leer(soloElOrden)))
    },
  }
}
