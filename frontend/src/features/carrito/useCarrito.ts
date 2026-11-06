import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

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
import { useSesion } from "@/auth/SesionProvider"

// La clave lleva al dueño: al entrar o salir nunca se muestra el carrito de la cuenta anterior.
const claveCarrito = (idUsuario?: number) =>
  ["carrito", idUsuario ?? "invitado"] as const

/** OPERADOR y ADMIN no tienen carrito: el API les responde 403. */
export function useTieneCarrito() {
  const { usuario } = useSesion()
  return !usuario || usuario.rol === "CLIENTE"
}

export function useCarrito() {
  const { usuario, cargando } = useSesion()
  const tieneCarrito = useTieneCarrito()

  return useQuery({
    queryKey: claveCarrito(usuario?.idUsuario),
    queryFn: () => obtenerCarrito(usuario?.rol === "CLIENTE"),
    // Mientras se reanuda la sesión aún no hay JWT: se leería como invitado.
    enabled: !cargando && tieneCarrito,
    // Precios y existencias cambian, y otra pestaña puede haber tocado el carrito.
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
}

function useCambioCarrito<Datos>(accion: (datos: Datos) => Promise<Carrito>) {
  const consultas = useQueryClient()
  const { usuario } = useSesion()
  const clave = claveCarrito(usuario?.idUsuario)

  return useMutation({
    mutationFn: accion,
    scope: { id: "carrito" },
    onSuccess: (carrito) => consultas.setQueryData(clave, carrito),
    // Un rechazo suele significar que el carrito cambió: se muestra el real.
    onError: () => consultas.invalidateQueries({ queryKey: clave }),
  })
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
export const useVaciarCarrito = () => useCambioCarrito(vaciarCarrito)
export const useAplicarCupon = () => useCambioCarrito(aplicarCupon)
export const useQuitarCupon = () => useCambioCarrito(quitarCupon)
