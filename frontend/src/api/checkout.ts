import { cliente } from "@/api/cliente"
import type { DatosDireccion } from "@/api/direcciones"
import type { Pedido } from "@/api/pedidos"

export interface LineaCheckout {
  idVariante: number
  sku: string
  nombreProducto: string
  cantidad: number
  precioUnitario: number
  descuentoLinea: number
  totalLinea: number
}

export interface Checkout {
  idCheckout: number
  estado: string
  expiraEn: string
  segundosRestantes: number
  direccion: DatosDireccion
  cupon: string | null
  lineas: LineaCheckout[]
  resumen: {
    subtotal: number
    descuento: number
    costoEnvio: number
    total: number
  }
}

export interface DatosPago {
  /** Lo que el cliente vio en pantalla: si no coincide con lo congelado, el API no cobra. */
  totalEsperado: number
  ultimosDigitos: string
}

// Si se agota, el cobro queda en duda y se reintenta con la misma clave, sin riesgo de cobrar dos veces.
const TIEMPO_MAXIMO_PAGO = 30_000

export async function iniciarCheckout(idDireccion: number) {
  const { data } = await cliente.post<{ checkout: Checkout }>("/checkout", {
    idDireccion,
  })
  return data.checkout
}

export async function obtenerCheckout(idCheckout: number) {
  const { data } = await cliente.get<{ checkout: Checkout }>(
    `/checkout/${idCheckout}`
  )
  return data.checkout
}

export async function cancelarCheckout(idCheckout: number) {
  const { data } = await cliente.delete<{ checkout: Checkout }>(
    `/checkout/${idCheckout}`
  )
  return data.checkout
}

export async function pagarCheckout(
  idCheckout: number,
  clave: string,
  { totalEsperado, ultimosDigitos }: DatosPago
) {
  const { data } = await cliente.post<{ pedido: Pedido }>(
    `/checkout/${idCheckout}/pagar`,
    { totalEsperado, tarjeta: { ultimosDigitos } },
    { headers: { "Idempotency-Key": clave }, timeout: TIEMPO_MAXIMO_PAGO }
  )
  return data.pedido
}
