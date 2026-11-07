import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  actualizarProducto,
  agregarVariante,
  cambiarEstadoVariante,
  cambiarPrecioVariante,
  crearProducto,
  eliminarProducto,
  listarProductosAdmin,
  obtenerProductoAdmin,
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
import { CLAVE_PRODUCTOS, useRefrescarCatalogo } from "./useRefrescarCatalogo"

export const useProductosAdmin = (filtros: FiltrosProductos) =>
  useQuery({
    queryKey: [...CLAVE_PRODUCTOS, "lista", filtros],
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
    queryKey: [...CLAVE_PRODUCTOS, "detalle", idProducto],
    queryFn: () => obtenerProductoAdmin(idProducto!),
    enabled: idProducto !== null,
    // El formulario toma sus valores al abrir: nunca debe abrir con una copia vieja.
    gcTime: 0,
    networkMode: "always",
  })

export function useEliminarProducto() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: eliminarProducto,
    onSuccess: refrescar,
  })
}

export function useCrearProducto() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({ mutationFn: crearProducto, onSuccess: refrescar })
}

export function useActualizarProducto(idProducto: number) {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: (datos: DatosProductoAdmin) =>
      actualizarProducto(idProducto, datos),
    // También al fallar: si otra persona lo cambió, hay que mostrar lo vigente.
    onSettled: () => refrescar(),
  })
}

export function useAgregarVariante(idProducto: number) {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: (datos: DatosVariante) => agregarVariante(idProducto, datos),
    onSuccess: refrescar,
  })
}

export function useCambiarPrecioVariante() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: ({
      variante,
      precio,
    }: {
      variante: VarianteAdmin
      precio: number
    }) => cambiarPrecioVariante(variante, precio),
    onSettled: () => refrescar(),
  })
}

export function useCambiarEstadoVariante(idProducto: number) {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: (variante: VarianteAdmin) =>
      cambiarEstadoVariante(idProducto, variante),
    onSettled: () => refrescar(),
  })
}
