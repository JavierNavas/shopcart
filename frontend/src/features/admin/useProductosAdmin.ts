import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { eliminarProducto, listarProductosAdmin } from "@/api/adminCatalogo"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  aConsultaProductos,
  escribirFiltrosProductos,
  leerFiltrosProductos,
  type FiltrosProductos,
} from "./filtrosProductos"

const CLAVE = ["admin", "productos"]

export const useProductosAdmin = (filtros: FiltrosProductos) =>
  useQuery({
    queryKey: [...CLAVE, "lista", filtros],
    queryFn: () => listarProductosAdmin(aConsultaProductos(filtros)),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosProductos() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosProductos(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosProductos>) =>
      setParams(escribirFiltrosProductos({ ...filtros, page: 1, ...cambios })),
  }
}

export function useEliminarProducto() {
  const consultas = useQueryClient()

  return useMutacionUnica({
    mutationFn: eliminarProducto,
    onSuccess: () => {
      // La tienda deja de mostrarlo, se borre o se desactive.
      void consultas.invalidateQueries({ queryKey: ["catalogo"] })
      return consultas.invalidateQueries({ queryKey: CLAVE })
    },
  })
}
