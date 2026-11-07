import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  listarExistencias,
  registrarMovimiento,
  type DatosMovimiento,
  type TipoMovimiento,
} from "@/api/inventario"
import { useRefrescarCatalogo } from "@/features/admin/useRefrescarCatalogo"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  aConsultaExistencias,
  escribirFiltrosInventario,
  leerFiltrosInventario,
  type FiltrosInventario,
} from "./filtrosInventario"

const CLAVE = ["inventario"]

export const useExistencias = (filtros: FiltrosInventario) =>
  useQuery({
    queryKey: [...CLAVE, "existencias", filtros],
    queryFn: () => listarExistencias(aConsultaExistencias(filtros)),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosInventario() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosInventario(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosInventario>) =>
      setParams(escribirFiltrosInventario({ ...filtros, page: 1, ...cambios })),
  }
}

interface Movimiento {
  idVariante: number
  datos: DatosMovimiento
}

export function useRegistrarMovimiento(tipo: TipoMovimiento) {
  const consultas = useQueryClient()
  const refrescarCatalogo = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: ({ idVariante, datos }: Movimiento) =>
      registrarMovimiento(tipo, idVariante, datos),
    // También al fallar: un rechazo por existencia suele venir de datos ya viejos en pantalla.
    onSettled: () =>
      Promise.all([
        consultas.invalidateQueries({ queryKey: CLAVE }),
        refrescarCatalogo(),
      ]),
  })
}
