import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  listarExistencias,
  listarKardex,
  registrarMovimiento,
  verificarKardex,
  type DatosMovimiento,
  type TipoMovimiento,
} from "@/api/inventario"
import {
  CLAVE_INVENTARIO as CLAVE,
  useRefrescarCatalogo,
} from "@/features/admin/useRefrescarCatalogo"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import { MOVIMIENTOS_POR_PAGINA } from "./filtrosKardex"

import {
  aConsultaExistencias,
  escribirFiltrosInventario,
  leerFiltrosInventario,
  type FiltrosInventario,
} from "./filtrosInventario"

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

export const useKardex = (idVariante: number | null, page: number) =>
  useQuery({
    queryKey: [...CLAVE, "kardex", idVariante, page],
    queryFn: () => listarKardex(idVariante!, page, MOVIMIENTOS_POR_PAGINA),
    enabled: idVariante !== null,
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

export const useVerificacionKardex = () =>
  useQuery({
    queryKey: [...CLAVE, "verificacion"],
    queryFn: verificarKardex,
    networkMode: "always",
  })

/** El API de kardex no trae la variante: se busca por SKU y se confirma con el id de la ruta. */
export function useVarianteDeKardex(idVariante: number) {
  const { data } = useQuery({
    queryKey: [...CLAVE, "variante", idVariante],
    queryFn: () =>
      listarExistencias({
        idVariante,
        soloAgotados: false,
        page: 1,
        pageSize: 1,
      }),
    networkMode: "always",
  })

  return data?.items[0]
}

interface Movimiento {
  tipo: TipoMovimiento
  idVariante: number
  datos: DatosMovimiento
}

export function useRegistrarMovimiento() {
  const refrescarCatalogo = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: ({ tipo, idVariante, datos }: Movimiento) =>
      registrarMovimiento(tipo, idVariante, datos),
    // También al fallar: un rechazo por existencia suele venir de datos ya viejos en pantalla.
    onSettled: () => refrescarCatalogo(),
  })
}
