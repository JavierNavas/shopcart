import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"

import {
  agregarAlCarrito,
  aplicarCupon,
  cambiarCantidad,
  obtenerCarrito,
  quitarCupon,
  quitarDelCarrito,
  vaciarCarrito,
  type Carrito,
} from "@/api/carrito"
import { mensajeDeError } from "@/api/errores"
import { puedeComprar } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { toast } from "@/components/ui/toast"

/** Tope por producto del API (ADR-32). */
export const MAX_POR_LINEA = 1000

// La clave lleva al dueño: al entrar o salir nunca se muestra el carrito de la cuenta anterior.
const claveCarrito = (idUsuario?: number) =>
  ["carrito", idUsuario ?? "invitado"] as const

/** Falso mientras se reanuda la sesión: aún no hay JWT y se leería como invitado. */
export function useTieneCarrito() {
  const { usuario, cargando } = useSesion()
  return !cargando && puedeComprar(usuario?.rol)
}

export function useCarrito() {
  const { usuario } = useSesion()
  const tieneCarrito = useTieneCarrito()

  return useQuery({
    queryKey: claveCarrito(usuario?.idUsuario),
    queryFn: () => obtenerCarrito(usuario?.rol === "CLIENTE"),
    enabled: tieneCarrito,
    // Precios y existencias cambian, y otra pestaña puede haber tocado el carrito.
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
}

function useCambioCarrito<Datos>(
  accion: (datos: Datos) => Promise<Carrito>,
  { avisarError = true } = {}
) {
  const consultas = useQueryClient()
  const { usuario } = useSesion()
  const clave = claveCarrito(usuario?.idUsuario)
  const ocupada = useRef(false)

  const mutacion = useMutation({
    mutationFn: accion,
    scope: { id: "carrito" },
    onSuccess: (carrito) => consultas.setQueryData(clave, carrito),
    onError: (error) => {
      if (avisarError) {
        toast.add({
          title: "No se pudo actualizar el carrito",
          description: mensajeDeError(error),
          type: "error",
        })
      }
      // Un rechazo suele significar que el carrito cambió: se muestra el real.
      return consultas.invalidateQueries({ queryKey: clave })
    },
    onSettled: () => {
      ocupada.current = false
    },
  })

  // `isPending` llega después del segundo clic de un doble clic: sumaría dos veces.
  const mutate: typeof mutacion.mutate = (...argumentos) => {
    if (ocupada.current) return
    ocupada.current = true
    mutacion.mutate(...argumentos)
  }

  return { ...mutacion, mutate }
}

export const useAgregarAlCarrito = () =>
  useCambioCarrito(
    ({ idVariante, cantidad }: { idVariante: number; cantidad: number }) =>
      agregarAlCarrito(idVariante, cantidad)
  )

export const useCambiarCantidad = () =>
  useCambioCarrito(
    ({ idVariante, cantidad }: { idVariante: number; cantidad: number }) =>
      cambiarCantidad(idVariante, cantidad)
  )

export const useQuitarDelCarrito = () => useCambioCarrito(quitarDelCarrito)
export const useVaciarCarrito = () => useCambioCarrito<void>(vaciarCarrito)
// El formulario muestra el rechazo en su campo, con el motivo exacto del API.
export const useAplicarCupon = () =>
  useCambioCarrito(aplicarCupon, { avisarError: false })
export const useQuitarCupon = () => useCambioCarrito<void>(quitarCupon)
