import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  listarCategorias,
  listarProductos,
  obtenerProducto,
} from "@/api/catalogo"

import {
  aConsulta,
  escribirFiltros,
  leerFiltros,
  type FiltrosCatalogo,
} from "./filtros"

export const useCategorias = () =>
  useQuery({
    queryKey: ["catalogo", "categorias"],
    queryFn: listarCategorias,
  })

export const useProductos = (filtros: FiltrosCatalogo) =>
  useQuery({
    queryKey: ["catalogo", "productos", filtros],
    queryFn: () => listarProductos(aConsulta(filtros)),
    placeholderData: keepPreviousData,
  })

export const useProducto = (idProducto: number | null) =>
  useQuery({
    queryKey: ["catalogo", "producto", idProducto],
    queryFn: () => obtenerProducto(idProducto!),
    enabled: idProducto !== null,
  })

/** Los filtros viven en la URL: así sobreviven a recargar y se pueden compartir. */
export function useFiltrosCatalogo() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltros(params), [params])

  // Cambiar un filtro cambia los resultados, por eso vuelve a la primera página.
  const buscarCon = (cambios: Partial<FiltrosCatalogo>) =>
    `?${escribirFiltros({ ...filtros, page: 1, ...cambios })}`

  return {
    filtros,
    buscarCon,
    cambiar: (cambios: Partial<FiltrosCatalogo>) =>
      setParams(escribirFiltros({ ...filtros, page: 1, ...cambios })),
    limpiar: () => setParams({}),
  }
}
