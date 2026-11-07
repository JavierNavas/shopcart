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
import { codigoDeError, estadoDeError, mensajeDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"
import { toast } from "@/components/ui/toast"
import { CLAVE_CAMBIOS } from "@/features/carrito/useCarrito"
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

/** Un pago sin resolver pudo cobrarse: devuelve su id para ofrecer revisarlo antes de pagar otra vez. */
export function usePagoEnDuda() {
  const { usuario } = useSesion()
  const [pagoEnDuda] = useState(() => {
    const idCheckout = checkoutDeEstaPestana()
    return idCheckout !== null && leerIntento(idCheckout) ? idCheckout : null
  })

  return usuario?.rol === "CLIENTE" ? pagoEnDuda : null
}

const yaNoEstaActiva = (error: unknown) =>
  [404, 409].includes(estadoDeError(error) ?? 0)

function olvidarPagoResuelto(idCheckout: number) {
  olvidarIntento(idCheckout)
  if (checkoutDeEstaPestana() === idCheckout) olvidarCheckout()
}

/** Un checkout cancelado o vencido no se cobró: ya no hay pago que revisar. */
export function useOlvidarPagoSinCobro(idCheckout: number, sinCobro: boolean) {
  useEffect(() => {
    if (sinCobro) olvidarPagoResuelto(idCheckout)
  }, [idCheckout, sinCobro])
}

export function useLiberarReserva() {
  const consultas = useQueryClient()

  return useMutacionUnica({
    mutationFn: cancelarCheckout,
    // Mismo bloqueo que los demás cambios: una cantidad editada a la vez daría un 409 engañoso.
    mutationKey: CLAVE_CAMBIOS,
    onError: (error) => {
      if (yaNoEstaActiva(error)) return
      toast.add({
        title: "No se pudo liberar la reserva",
        description: mensajeDeError(error),
        type: "error",
      })
    },
    // También si falla: quien recibe un 404 o 409 ya no tiene esa reserva y debe verlo.
    // Se espera la lectura: el botón sigue ocupado hasta que el aviso desaparece.
    onSettled: async (_datos, error, idCheckout) => {
      if (!error || yaNoEstaActiva(error)) olvidarPagoResuelto(idCheckout)
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ["carrito"] }),
        consultas.invalidateQueries({ queryKey: ["catalogo"] }),
      ])
    },
  })
}
