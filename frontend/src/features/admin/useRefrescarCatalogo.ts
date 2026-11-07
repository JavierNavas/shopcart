import { useQueryClient } from "@tanstack/react-query"

export const CLAVE_CATEGORIAS = ["admin", "categorias"]
export const CLAVE_PRODUCTOS = ["admin", "productos"]
export const CLAVE_INVENTARIO = ["inventario"]

/** Categorías, productos e inventario se muestran entre sí, y la tienda muestra todos. */
export function useRefrescarCatalogo() {
  const consultas = useQueryClient()

  return () =>
    Promise.all(
      [["catalogo"], CLAVE_CATEGORIAS, CLAVE_PRODUCTOS, CLAVE_INVENTARIO].map(
        (queryKey) => consultas.invalidateQueries({ queryKey })
      )
    )
}
