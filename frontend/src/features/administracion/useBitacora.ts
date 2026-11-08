import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { listarBitacora } from "@/api/bitacora"
import { useFiltrosUrl } from "@/lib/useFiltrosUrl"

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

export const useFiltrosBitacora = () =>
  useFiltrosUrl(leerFiltrosBitacora, escribirFiltrosBitacora)
