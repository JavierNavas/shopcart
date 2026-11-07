import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { cancelarPedido, listarPedidos, obtenerPedido } from "@/api/pedidos"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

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

export const usePedido = (idPedido: number | null) =>
  useQuery({
    queryKey: ["pedidos", "detalle", idPedido],
    queryFn: () => obtenerPedido(idPedido!),
    enabled: idPedido !== null,
    staleTime: 0,
    networkMode: "always",
  })

export function useCancelarPedido(idPedido: number) {
  const consultas = useQueryClient()

  return useMutacionUnica({
    mutationFn: () => cancelarPedido(idPedido),
    // Las unidades vuelven al catálogo.
    onSuccess: () => consultas.invalidateQueries({ queryKey: ["catalogo"] }),
    // También al fallar: si lo rechazó la base, el pedido ya cambió y hay que mostrar su estado real.
    onSettled: () => consultas.invalidateQueries({ queryKey: ["pedidos"] }),
  })
}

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
