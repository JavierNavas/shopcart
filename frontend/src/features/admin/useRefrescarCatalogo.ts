import { useQueryClient } from "@tanstack/react-query"

export const CLAVE_CATEGORIAS = ["admin", "categorias"]
export const CLAVE_PRODUCTOS = ["admin", "productos"]

/** Categorías y productos se muestran entre sí, y la tienda muestra ambos. */
export function useRefrescarCatalogo() {
  const consultas = useQueryClient()

  return () =>
    Promise.all(
      [["catalogo"], CLAVE_CATEGORIAS, CLAVE_PRODUCTOS].map((queryKey) =>
        consultas.invalidateQueries({ queryKey })
      )
    )
}
