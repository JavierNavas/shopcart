import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import { cancelarPedido, listarPedidos, obtenerPedido } from "@/api/pedidos"
import { useFiltrosUrl } from "@/lib/useFiltrosUrl"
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

export const useFiltrosPedidos = () =>
  useFiltrosUrl(leerFiltrosPedidos, escribirFiltrosPedidos)
