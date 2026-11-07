import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { listarBitacora } from "@/api/bitacora"
import { soloOrden } from "@/lib/ordenUrl"

import {
  aConsultaBitacora,
  escribirFiltrosBitacora,
  leerFiltrosBitacora,
  type FiltrosBitacora,
} from "./filtrosBitacora"

/** Sin caché: es un registro de auditoría, debe mostrar lo último que pasó. */
export const useBitacora = (filtros: FiltrosBitacora) =>
  useQuery({
    queryKey: ["bitacora", filtros],
    queryFn: () => listarBitacora(aConsultaBitacora(filtros)),
    placeholderData: keepPreviousData,
    staleTime: 0,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosBitacora() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosBitacora(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosBitacora>) =>
      setParams(escribirFiltrosBitacora({ ...filtros, page: 1, ...cambios })),
    limpiar: () =>
      setParams(escribirFiltrosBitacora({ ...soloOrden(filtros), page: 1 })),
  }
}
