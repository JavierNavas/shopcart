import { codigoDeError, estadoDeError } from "@/api/errores"

export interface IntentoDePago {
  clave: string
  ultimosDigitos: string
}

const CLAVE_CHECKOUT = "shopcart-checkout"
const claveIntento = (idCheckout: number) => `shopcart-pago-${idCheckout}`

// sessionStorage es por pestaña y sobrevive a recargar. Sin él, la memoria cubre al menos el doble envío.
const memoria = new Map<string, string>()

function leer(clave: string) {
  try {
    return sessionStorage.getItem(clave) ?? memoria.get(clave) ?? null
  } catch {
    return memoria.get(clave) ?? null
  }
}

function escribir(clave: string, valor: string) {
  memoria.set(clave, valor)
  try {
    sessionStorage.setItem(clave, valor)
  } catch {
    // Queda en memoria.
  }
}

function borrar(clave: string) {
  memoria.delete(clave)
  try {
    sessionStorage.removeItem(clave)
  } catch {
    // Solo estaba en memoria.
  }
}

export function leerIntento(idCheckout: number): IntentoDePago | null {
  const guardado = leer(claveIntento(idCheckout))
  if (guardado === null) return null
  try {
    return JSON.parse(guardado) as IntentoDePago
  } catch {
    borrar(claveIntento(idCheckout))
    return null
  }
}

/** Una clave por intento: repetir el mismo pago la reutiliza y el API no cobra dos veces. */
export function claveDePago(idCheckout: number, ultimosDigitos: string) {
  const intento = leerIntento(idCheckout)
  if (intento?.ultimosDigitos === ultimosDigitos) return intento.clave

  const clave = crypto.randomUUID()
  escribir(claveIntento(idCheckout), JSON.stringify({ clave, ultimosDigitos }))
  return clave
}

export const olvidarIntento = (idCheckout: number) =>
  borrar(claveIntento(idCheckout))

const RESPUESTAS_DEFINITIVAS = [402, 409, 422]

/**
 * Solo se olvida si el API ya decidió: guarda el rechazo con su clave y reintentarla daría lo mismo.
 * Sin respuesta, con 5xx o sin sesión, el cobro sigue en duda y debe repetirse con la misma clave.
 */
export function debeOlvidarClave(error: unknown) {
  const estado = estadoDeError(error)
  return (
    estado !== undefined &&
    RESPUESTAS_DEFINITIVAS.includes(estado) &&
    codigoDeError(error) !== "IDEMPOTENCIA_EN_PROCESO"
  )
}

export const recordarCheckout = (idCheckout: number) =>
  escribir(CLAVE_CHECKOUT, String(idCheckout))

export const olvidarCheckout = () => borrar(CLAVE_CHECKOUT)

/** La reserva propia cuenta contra la existencia: al volver al carrito hay que liberarla. */
export function checkoutDeEstaPestana() {
  const guardado = leer(CLAVE_CHECKOUT)
  return guardado === null ? null : Number(guardado)
}
