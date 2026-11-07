import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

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
import { useMutacionUnica } from "@/lib/useMutacionUnica"

/** Tope por producto del API (ADR-32). */
export const MAX_POR_LINEA = 1000

// La clave lleva al dueño: al entrar o salir nunca se muestra el carrito de la cuenta anterior.
const claveCarrito = (idUsuario?: number) =>
  ["carrito", idUsuario ?? "invitado"] as const

export const CLAVE_CAMBIOS = ["carrito"]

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
    // Sin red debe fallar y mostrar el error, no quedarse en pausa.
    networkMode: "always",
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

  return useMutacionUnica({
    mutationFn: accion,
    mutationKey: CLAVE_CAMBIOS,
    scope: { id: "carrito" },
    // Aquí y no en mutate(): este se ejecuta aunque la pantalla ya no esté.
    onSuccess: (carrito, datos) => {
      const antes = consultas.getQueryData<Carrito>(clave)
      consultas.setQueryData(clave, carrito)
      // Cambiar el carrito libera la reserva: esas unidades vuelven a la venta.
      if (antes?.idCheckoutActivo && !carrito.idCheckoutActivo) {
        void consultas.invalidateQueries({ queryKey: ["catalogo"] })
      }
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
  })
}

const MARGEN_VENCIMIENTO_MS = 1000

/** Con la pantalla quieta nada vuelve a pedir el carrito: al vencer la reserva hay que hacerlo. */
export function useReleerAlVencer(segundos: number | null) {
  const consultas = useQueryClient()

  useEffect(() => {
    if (segundos === null) return
    const espera = setTimeout(
      () => void consultas.invalidateQueries({ queryKey: ["carrito"] }),
      segundos * 1000 + MARGEN_VENCIMIENTO_MS
    )
    return () => clearTimeout(espera)
  }, [consultas, segundos])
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
