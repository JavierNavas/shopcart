import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { listarPedidos } from "@/api/pedidos"

import {
  aConsultaPedidos,
  escribirFiltrosOperacion,
  leerFiltrosOperacion,
  type FiltrosOperacion,
} from "./filtrosOperacion"

export const usePedidosPanel = (filtros: FiltrosOperacion) =>
  useQuery({
    queryKey: ["pedidos", "panel", filtros],
    queryFn: () => listarPedidos(aConsultaPedidos(filtros)),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosOperacion() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosOperacion(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosOperacion>) =>
      setParams(escribirFiltrosOperacion({ ...filtros, page: 1, ...cambios })),
    limpiar: () => setParams(new URLSearchParams()),
  }
}
