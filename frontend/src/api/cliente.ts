import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios"

// El access token vive solo en memoria: nunca en localStorage, donde un script podría leerlo.
let token: string | null = null
let renovacionEnCurso: Promise<string> | null = null
let avisarSesionPerdida = () => {}

export const cliente = axios.create({ baseURL: "/api", withCredentials: true })

export const obtenerToken = () => token

export const fijarToken = (nuevo: string | null) => {
  token = nuevo
}

export const alPerderSesion = (avisar: () => void) => {
  avisarSesionPerdida = avisar
}

/** Lo que no debe solaparse entre pestañas se hace por turnos: la segunda espera a la primera. */
export const porTurnos = <T>(
  nombre: string,
  tarea: () => Promise<T>
): Promise<T> =>
  navigator.locks ? navigator.locks.request(nombre, tarea) : tarea()

async function pedirRenovacion(): Promise<string> {
  try {
    // Reusar una cookie ya rotada cierra todas las sesiones: la segunda pestaña sale con la nueva.
    const { data } = await porTurnos("shopcart-renovacion", () =>
      cliente.post<{ accessToken: string }>("/auth/refresh")
    )
    token = data.accessToken
    return data.accessToken
  } catch (error) {
    // Solo un 401 significa que la sesión terminó; una falla temporal permite reintentar.
    if (error instanceof AxiosError && error.response?.status === 401) {
      token = null
      avisarSesionPerdida()
    }
    throw error
  } finally {
    renovacionEnCurso = null
  }
}

/** Una sola renovación a la vez: quien llegue mientras tanto comparte el resultado. */
export function renovarSesion(): Promise<string> {
  renovacionEnCurso ??= pedirRenovacion()
  return renovacionEnCurso
}

/** Cerrar sesión debe esperar: la cookie vigente es la que deja la renovación en curso. */
export async function esperarRenovacion() {
  await renovacionEnCurso?.catch(() => {})
}

const encabezadoDe = (valor: string) => `Bearer ${valor}`

cliente.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = encabezadoDe(token)
  return config
})

type Peticion = InternalAxiosRequestConfig & { reintentada?: boolean }

// En estas rutas un 401 es la respuesta real, no un token vencido.
const esRutaDeSesion = (url = "") =>
  ["/auth/login", "/auth/registro", "/auth/refresh", "/auth/logout"].includes(
    url
  )

cliente.interceptors.response.use(undefined, async (error: AxiosError) => {
  const peticion = error.config as Peticion | undefined
  const renovable =
    error.response?.status === 401 &&
    peticion &&
    !peticion.reintentada &&
    !esRutaDeSesion(peticion.url) &&
    token !== null
  if (!renovable) throw error

  peticion.reintentada = true
  // Si otra petición ya renovó, basta con reintentar con el token nuevo.
  const yaRenovado = peticion.headers.Authorization !== encabezadoDe(token!)
  if (!yaRenovado) await renovarSesion()
  return cliente.request(peticion)
})
