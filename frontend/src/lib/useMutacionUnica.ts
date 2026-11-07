import { useMutation, type UseMutationOptions } from "@tanstack/react-query"
import { useRef } from "react"

/**
 * Ignora un segundo envío mientras el primero sigue en curso: `isPending` llega después del segundo
 * clic de un doble clic. `networkMode: "always"` porque, sin red, el modo por defecto deja la
 * petición en pausa, sin error, y la envía sola al volver la conexión.
 */
export function useMutacionUnica<Resultado, Datos = void>(
  opciones: UseMutationOptions<Resultado, Error, Datos>
) {
  const ocupada = useRef(false)

  const mutacion = useMutation({
    networkMode: "always",
    ...opciones,
    onSettled: (...argumentos) => {
      ocupada.current = false
      return opciones.onSettled?.(...argumentos)
    },
  })

  const mutate: typeof mutacion.mutate = (...argumentos) => {
    if (ocupada.current) return
    ocupada.current = true
    mutacion.mutate(...argumentos)
  }

  return { ...mutacion, mutate }
}
