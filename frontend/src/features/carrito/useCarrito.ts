import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useRef } from "react"

import {
  agregarAlCarrito,
  aplicarCupon,
  cambiarCantidad,
  leerTokenCarrito,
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

// Sin red, el modo por defecto deja la petición en pausa, sin error, y la envía al volver.
const SIEMPRE = "always"
const CLAVE_CAMBIOS = ["carrito"]

/** Cualquier cambio en curso bloquea el carrito: la línea tocada podría dejar de existir. */
export const useCarritoOcupado = () =>
  useIsMutating({ mutationKey: CLAVE_CAMBIOS }) > 0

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
    networkMode: SIEMPRE,
    // Precios y existencias cambian, y otra pestaña puede haber tocado el carrito.
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
}

interface OpcionesCambio<Datos> {
  avisarError?: boolean
  alExito?: (datos: Datos) => void
}

function useCambioCarrito<Datos>(
  accion: (datos: Datos) => Promise<Carrito>,
  { avisarError = true, alExito }: OpcionesCambio<Datos> = {}
) {
  const consultas = useQueryClient()
  const { usuario } = useSesion()
  const clave = claveCarrito(usuario?.idUsuario)
  const ocupada = useRef(false)

  const mutacion = useMutation({
    mutationFn: accion,
    mutationKey: CLAVE_CAMBIOS,
    networkMode: SIEMPRE,
    scope: { id: "carrito" },
    // Aquí y no en mutate(): este se ejecuta aunque la pantalla ya no esté.
    onSuccess: (carrito, datos) => {
      consultas.setQueryData(clave, carrito)
      alExito?.(datos)
      // Escribir borra el error de una fusión fallida: se vuelve a intentar para no esconderla.
      if (usuario?.rol === "CLIENTE" && leerTokenCarrito()) {
        void consultas.invalidateQueries({ queryKey: clave })
      }
    },
    onError: (error) => {
      if (avisarError) {
        toast.add({
          title: "No se pudo actualizar el carrito",
          description: mensajeDeError(error),
          type: "error",
        })
      }
      // Un rechazo suele significar que el carrito o la existencia cambiaron: se muestra lo real.
      void consultas.invalidateQueries({ queryKey: ["catalogo", "producto"] })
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

interface ProductoAgregado {
  idVariante: number
  cantidad: number
  nombreProducto: string
}

export const useAgregarAlCarrito = () =>
  useCambioCarrito(
    ({ idVariante, cantidad }: ProductoAgregado) =>
      agregarAlCarrito(idVariante, cantidad),
    {
      alExito: ({ nombreProducto }) =>
        toast.add({
          title: "Agregado al carrito",
          description: nombreProducto,
          type: "success",
        }),
    }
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
