import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  actualizarCupon,
  crearCupon,
  eliminarCupon,
  listarCupones,
  type Cupon,
  type DatosCupon,
} from "@/api/cupones"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  aConsultaCupones,
  escribirFiltrosCupones,
  leerFiltrosCupones,
  type FiltrosCupones,
} from "./filtrosCupones"

const CLAVE = ["cupones"]

export const useCupones = (filtros: FiltrosCupones) =>
  useQuery({
    queryKey: [...CLAVE, filtros],
    queryFn: () => listarCupones(aConsultaCupones(filtros)),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosCupones() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosCupones(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosCupones>) =>
      setParams(escribirFiltrosCupones({ ...filtros, page: 1, ...cambios })),
  }
}

function useRefrescarCupones() {
  const consultas = useQueryClient()
  return () => consultas.invalidateQueries({ queryKey: CLAVE })
}

// También al fallar: si otra persona lo cambió, hay que mostrar lo vigente.
export function useGuardarCupon() {
  const refrescar = useRefrescarCupones()

  return useMutacionUnica({
    mutationFn: ({ cupon, datos }: { cupon?: Cupon; datos: DatosCupon }) =>
      cupon
        ? actualizarCupon(cupon.idCupon, {
            ...datos,
            versionEdicion: cupon.versionEdicion,
          })
        : crearCupon(datos),
    onSettled: () => refrescar(),
  })
}

export function useEliminarCupon() {
  const refrescar = useRefrescarCupones()

  return useMutacionUnica({
    mutationFn: (idCupon: number) => eliminarCupon(idCupon),
    onSettled: () => refrescar(),
  })
}
