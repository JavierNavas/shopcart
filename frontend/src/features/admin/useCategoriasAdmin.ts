import { useQuery, useQueryClient } from "@tanstack/react-query"

import {
  actualizarCategoria,
  crearCategoria,
  eliminarCategoria,
  listarCategoriasAdmin,
  type CategoriaAdmin,
  type DatosCategoria,
} from "@/api/adminCatalogo"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

const CLAVE = ["admin", "categorias"]

export const useCategoriasAdmin = () =>
  useQuery({
    queryKey: CLAVE,
    queryFn: listarCategoriasAdmin,
    networkMode: "always",
  })

function useRefrescar() {
  const consultas = useQueryClient()
  return () => {
    // La tienda muestra las mismas categorías.
    void consultas.invalidateQueries({ queryKey: ["catalogo"] })
    return consultas.invalidateQueries({ queryKey: CLAVE })
  }
}

export function useGuardarCategoria(categoria?: CategoriaAdmin) {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: (datos: DatosCategoria) =>
      categoria
        ? actualizarCategoria(categoria.idCategoria, {
            ...datos,
            activa: categoria.activa,
          })
        : crearCategoria(datos),
    onSuccess: refrescar,
  })
}

export function useCambiarEstadoCategoria() {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: ({
      idCategoria,
      nombre,
      descripcion,
      activa,
    }: CategoriaAdmin) =>
      actualizarCategoria(idCategoria, {
        nombre,
        descripcion,
        activa: !activa,
      }),
    onSuccess: refrescar,
  })
}

export function useEliminarCategoria() {
  const refrescar = useRefrescar()

  return useMutacionUnica({
    mutationFn: eliminarCategoria,
    onSuccess: refrescar,
  })
}
