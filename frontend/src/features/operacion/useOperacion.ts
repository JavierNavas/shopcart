import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  cambiarEstadoPedido,
  listarPedidos,
  type EstadoPedido,
} from "@/api/pedidos"
import { useRefrescarCatalogo } from "@/features/admin/useRefrescarCatalogo"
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

export function useCambiarEstado(idPedido: number) {
  const consultas = useQueryClient()
  const refrescarCatalogo = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: ({ estado, comentario }: CambioDeEstado) =>
      cambiarEstadoPedido(idPedido, estado, comentario),
    // También al fallar: si otra persona ya lo movió, hay que mostrar el estado real.
    onSettled: () =>
      Promise.all([
        consultas.invalidateQueries({ queryKey: ["pedidos"] }),
        refrescarCatalogo(),
      ]),
  })
}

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
