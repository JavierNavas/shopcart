import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import {
  cambiarEstadoPedido,
  listarPedidos,
  registrarDevolucion,
  type DatosDevolucion,
  type EstadoPedido,
} from "@/api/pedidos"
import { useRefrescarCatalogo } from "@/features/admin/useRefrescarCatalogo"
import { useFiltrosUrl } from "@/lib/useFiltrosUrl"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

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

interface CambioDeEstado {
  estado: EstadoPedido
  comentario?: string
}

/** También al fallar: si otra persona ya lo movió, hay que mostrar el estado real. */
function useRefrescarPedidos() {
  const consultas = useQueryClient()
  const refrescarCatalogo = useRefrescarCatalogo()

  return () =>
    Promise.all([
      consultas.invalidateQueries({ queryKey: ["pedidos"] }),
      refrescarCatalogo(),
    ])
}

export function useCambiarEstado(idPedido: number) {
  const refrescar = useRefrescarPedidos()

  return useMutacionUnica({
    mutationFn: ({ estado, comentario }: CambioDeEstado) =>
      cambiarEstadoPedido(idPedido, estado, comentario),
    onSettled: () => refrescar(),
  })
}

export function useRegistrarDevolucion(idPedido: number) {
  const refrescar = useRefrescarPedidos()

  return useMutacionUnica({
    mutationFn: (datos: DatosDevolucion) =>
      registrarDevolucion(idPedido, datos),
    onSettled: () => refrescar(),
  })
}

export const useFiltrosOperacion = () =>
  useFiltrosUrl(leerFiltrosOperacion, escribirFiltrosOperacion)
