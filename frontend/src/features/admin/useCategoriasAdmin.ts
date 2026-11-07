import { useQuery } from "@tanstack/react-query"

import {
  actualizarCategoriaVigente,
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
        ? actualizarCategoriaVigente(categoria, datos)
        : crearCategoria(datos),
    onSuccess: refrescar,
  })
}

export function useCambiarEstadoCategoria() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: (categoria: CategoriaAdmin) =>
      actualizarCategoriaVigente(categoria, { activa: !categoria.activa }),
    onSuccess: refrescar,
  })
}

export function useEliminarCategoria() {
  const refrescar = useRefrescarCatalogo()

  return useMutacionUnica({
    mutationFn: eliminarCategoria,
    onSuccess: refrescar,
  })
}
