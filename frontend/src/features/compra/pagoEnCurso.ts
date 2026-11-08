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

/** `crypto.randomUUID` solo existe con HTTPS o en localhost; `getRandomValues` funciona siempre. */
function nuevaClave() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Mientras un intento siga sin resolver no se reemplaza, aunque cambien los dígitos: pudo haberse
 * cobrado, y solo su clave y sus datos recuperan ese pedido. Se resuelve con `olvidarIntento`.
 */
export function intentoDePago(
  idCheckout: number,
  ultimosDigitos: string
): IntentoDePago {
  // Se llega a pagar por varias rutas: aquí se recuerda de cuál hay que revisar un pago sin resolver.
  escribir(CLAVE_CHECKOUT, String(idCheckout))
  const enCurso = leerIntento(idCheckout)
  if (enCurso) return enCurso

  const intento = { clave: nuevaClave(), ultimosDigitos }
  escribir(claveIntento(idCheckout), JSON.stringify(intento))
  return intento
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

/** Al volver al carrito, un intento sin resolver de este checkout se ofrece para revisarlo. */
export function checkoutDeEstaPestana() {
  const guardado = leer(CLAVE_CHECKOUT)
  return guardado === null ? null : Number(guardado)
}
