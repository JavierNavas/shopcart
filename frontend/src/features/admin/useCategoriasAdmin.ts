import { useQuery } from "@tanstack/react-query"

import {
  actualizarCategoria,
  cambiarEstadoCategoria,
  crearCategoria,
  eliminarCategoria,
  listarCategoriasAdmin,
  type CategoriaAdmin,
  type DatosCategoria,
} from "@/api/adminCatalogo"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import { CLAVE_CATEGORIAS, useRefrescarCatalogo } from "./useRefrescarCatalogo"

export const useCategoriasAdmin = () =>
  useQuery({
    queryKey: CLAVE_CATEGORIAS,
    queryFn: listarCategoriasAdmin,
    networkMode: "always",
  })

export function useGuardarCategoria(categoria?: CategoriaAdmin) {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: (datos: DatosCategoria) =>
      categoria
        ? actualizarCategoria(categoria.idCategoria, {
            ...datos,
            activa: categoria.activa,
            versionEdicion: categoria.versionEdicion,
          })
        : crearCategoria(datos),
    // También al fallar: si otra persona la cambió, hay que mostrar lo vigente.
    onSettled: () => refrescar(),
  })
}

export function useCambiarEstadoCategoria() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: cambiarEstadoCategoria,
    onSettled: () => refrescar(),
  })
}

export function useEliminarCategoria() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: eliminarCategoria,
    onSuccess: refrescar,
  })
}
