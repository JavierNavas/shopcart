import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import { cancelarCheckout, iniciarCheckout } from "@/api/checkout"
import { estadoDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  checkoutDeEstaPestana,
  olvidarCheckout,
  olvidarIntento,
  recordarCheckout,
} from "./pagoEnCurso"

export const useIniciarCheckout = () =>
  useMutacionUnica({
    mutationFn: iniciarCheckout,
    onSuccess: ({ idCheckout }) => recordarCheckout(idCheckout),
  })

/**
 * La reserva propia cuenta contra la existencia: quien vuelve al carrito sin cancelar vería
 * "Se agotó" por sus propias unidades hasta que venza. Por eso se libera al abrir el carrito.
 */
export function useLiberarReserva() {
  const consultas = useQueryClient()
  const { usuario } = useSesion()
  const esCliente = usuario?.rol === "CLIENTE"

  useEffect(() => {
    const idCheckout = checkoutDeEstaPestana()
    if (!esCliente || idCheckout === null) return

    const olvidar = () => {
      olvidarCheckout()
      olvidarIntento(idCheckout)
    }
    cancelarCheckout(idCheckout).then(
      () => {
        olvidar()
        void consultas.invalidateQueries({ queryKey: ["carrito"] })
        void consultas.invalidateQueries({ queryKey: ["catalogo"] })
      },
      (error: unknown) => {
        // Ya no está activo o no existe: no queda nada que liberar. Lo demás se reintenta luego.
        const estado = estadoDeError(error)
        if (estado === 404 || estado === 409) olvidar()
      }
    )
  }, [esCliente, consultas])
}
