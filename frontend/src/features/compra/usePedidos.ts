import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { listarPedidos } from "@/api/pedidos"

import {
  escribirFiltrosPedidos,
  leerFiltrosPedidos,
  PEDIDOS_POR_PAGINA,
  type FiltrosPedidos,
} from "./filtrosPedidos"

export const usePedidos = (filtros: FiltrosPedidos) =>
  useQuery({
    queryKey: ["pedidos", "lista", filtros],
    queryFn: () => listarPedidos({ ...filtros, pageSize: PEDIDOS_POR_PAGINA }),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Estado y página viven en la URL: sobreviven a recargar y al botón atrás. */
export function useFiltrosPedidos() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosPedidos(params), [params])

  return {
    filtros,
    cambiar: (nuevos: FiltrosPedidos) =>
      setParams(escribirFiltrosPedidos(nuevos)),
  }
}
