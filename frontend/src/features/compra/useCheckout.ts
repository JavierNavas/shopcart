import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router"

import {
  cancelarCheckout,
  iniciarCheckout,
  obtenerCheckout,
  pagarCheckout,
  type DatosPago,
} from "@/api/checkout"
import { codigoDeError, estadoDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  checkoutDeEstaPestana,
  debeOlvidarClave,
  intentoDePago,
  leerIntento,
  olvidarCheckout,
  olvidarIntento,
  recordarCheckout,
} from "./pagoEnCurso"

const REINTENTOS_EN_PROCESO = 3
const ESPERA_EN_PROCESO = 1500

export const useCheckout = (idCheckout: number | null) =>
  useQuery({
    queryKey: ["checkout", idCheckout],
    queryFn: () => obtenerCheckout(idCheckout!),
    enabled: idCheckout !== null,
    networkMode: "always",
    // El temporizador se corrige con lo que diga el servidor al volver a la pestaña.
    staleTime: 0,
    refetchOnWindowFocus: true,
  })

export function usePagar() {
  const consultas = useQueryClient()
  const navegar = useNavigate()

  return useMutacionUnica({
    mutationFn: ({
      idCheckout,
      ...pago
    }: DatosPago & { idCheckout: number }) => {
      const { clave, ultimosDigitos } = intentoDePago(
        idCheckout,
        pago.ultimosDigitos
      )
      return pagarCheckout(idCheckout, clave, { ...pago, ultimosDigitos })
    },
    // Otra petición con la misma clave sigue en curso: su resultado es este mismo pago.
    retry: (intentos, error) =>
      intentos < REINTENTOS_EN_PROCESO &&
      codigoDeError(error) === "IDEMPOTENCIA_EN_PROCESO",
    retryDelay: ESPERA_EN_PROCESO,
    // Aquí y no por llamada: esto corre aunque el cliente ya haya salido de la pantalla de pago.
    onSuccess: ({ idPedido }, { idCheckout }) => {
      olvidarIntento(idCheckout)
      olvidarCheckout()
      void navegar(`/mis-pedidos/${idPedido}`, { replace: true })
      void consultas.invalidateQueries({ queryKey: ["carrito"] })
      void consultas.invalidateQueries({ queryKey: ["catalogo"] })
      void consultas.invalidateQueries({ queryKey: ["pedidos"] })
    },
    onError: (error, { idCheckout }) => {
      if (!debeOlvidarClave(error)) return
      olvidarIntento(idCheckout)
      void consultas.invalidateQueries({ queryKey: ["carrito"] })
    },
  })
}

export const useIniciarCheckout = () =>
  useMutacionUnica({
    mutationFn: iniciarCheckout,
    onSuccess: ({ idCheckout }) => recordarCheckout(idCheckout),
  })

/**
 * La reserva propia cuenta contra la existencia: quien vuelve al carrito sin cancelar vería
 * "Se agotó" por sus propias unidades hasta que venza. Por eso se libera al abrir el carrito.
 * Con un pago sin resolver no se toca, porque pudo cobrarse: devuelve su id para ofrecer revisarlo.
 */
export function useLiberarReserva() {
  const consultas = useQueryClient()
  const { usuario } = useSesion()
  const esCliente = usuario?.rol === "CLIENTE"
  const [pagoEnDuda] = useState(() => {
    const idCheckout = checkoutDeEstaPestana()
    return idCheckout !== null && leerIntento(idCheckout) ? idCheckout : null
  })

  useEffect(() => {
    const idCheckout = checkoutDeEstaPestana()
    if (!esCliente || idCheckout === null || pagoEnDuda !== null) return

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
  }, [esCliente, consultas, pagoEnDuda])

  return esCliente ? pagoEnDuda : null
}
