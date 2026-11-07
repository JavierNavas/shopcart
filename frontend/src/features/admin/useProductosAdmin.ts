import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  actualizarProducto,
  actualizarVariante,
  agregarVariante,
  crearProducto,
  eliminarProducto,
  listarProductosAdmin,
  obtenerProductoAdmin,
  type CambiosVariante,
  type DatosProductoAdmin,
  type DatosVariante,
  type VarianteAdmin,
} from "@/api/adminCatalogo"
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

export const useProductoAdmin = (idProducto: number | null) =>
  useQuery({
    queryKey: [...CLAVE, "detalle", idProducto],
    queryFn: () => obtenerProductoAdmin(idProducto!),
    enabled: idProducto !== null,
    networkMode: "always",
  })

/** Lo que cambia aquí también lo muestra la tienda. */
function useRefrescar() {
  const consultas = useQueryClient()
  return () => {
    void consultas.invalidateQueries({ queryKey: ["catalogo"] })
    return consultas.invalidateQueries({ queryKey: CLAVE })
  }
}

export function useEliminarProducto() {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: eliminarProducto,
    onSuccess: refrescar,
  })
}

export function useCrearProducto() {
  const refrescar = useRefrescar()

  return useMutacionUnica({ mutationFn: crearProducto, onSuccess: refrescar })
}

export function useActualizarProducto(idProducto: number) {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: (datos: DatosProductoAdmin) =>
      actualizarProducto(idProducto, datos),
    onSuccess: refrescar,
  })
}

export function useAgregarVariante(idProducto: number) {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: (datos: DatosVariante) => agregarVariante(idProducto, datos),
    onSuccess: refrescar,
  })
}

interface CambioVariante {
  variante: VarianteAdmin
  cambios: CambiosVariante
}

export function useActualizarVariante(idProducto: number) {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: ({ variante, cambios }: CambioVariante) =>
      actualizarVariante(idProducto, variante, cambios),
    onSuccess: refrescar,
  })
}
