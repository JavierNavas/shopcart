import { isAxiosError } from "axios"

interface CuerpoError {
  error?: {
    code?: string
    message?: string
    details?: { campo: string; mensaje: string }[]
  }
}

const SIN_CONEXION =
  "No hay conexión con la tienda. Revisa tu internet e inténtalo de nuevo."
const DEMASIADOS_INTENTOS =
  "Demasiados intentos. Espera un minuto e inténtalo de nuevo."
const DESCONOCIDO = "Algo falló. Inténtalo de nuevo en unos minutos."

export function mensajeDeError(error: unknown): string {
  if (!isAxiosError<CuerpoError>(error)) return DESCONOCIDO
  if (!error.response) return SIN_CONEXION
  // Otro 429 trae su propio motivo y una espera distinta: lo dice el mensaje del API.
  if (codigoDeError(error) === "DEMASIADAS_RESERVAS") {
    return error.response.data?.error?.message ?? DESCONOCIDO
  }
  if (error.response.status === 429) return DEMASIADOS_INTENTOS
  return error.response.data?.error?.message ?? DESCONOCIDO
}

export function codigoDeError(error: unknown): string | undefined {
  if (!isAxiosError<CuerpoError>(error)) return undefined
  return error.response?.data?.error?.code
}

/** `undefined` si no hubo respuesta: la petición pudo llegar al servidor o no. */
export function estadoDeError(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined
}

/** Sin respuesta o con un 5xx no se sabe si el servidor alcanzó a guardar. */
export function pudoAplicarse(error: unknown) {
  const estado = estadoDeError(error)
  return estado === undefined || estado >= 500
}

/** Convierte `body.correo` en `correo` para colocar cada mensaje en su campo. */
export function erroresDeCampo(error: unknown): Record<string, string> {
  if (!isAxiosError<CuerpoError>(error)) return {}
  const detalles = error.response?.data?.error?.details ?? []
  return Object.fromEntries(
    detalles.map(({ campo, mensaje }) => [
      campo.split(".").slice(1).join("."),
      mensaje,
    ])
  )
}
