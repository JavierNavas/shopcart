import { useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { esperarColaCarrito } from "@/api/carrito"
import { alPerderSesion, esperarRenovacion, fijarToken } from "@/api/cliente"
import {
  cerrarSesion,
  iniciarSesion,
  reanudarSesion,
  type Credenciales,
  type Usuario,
} from "@/api/sesion"

interface Sesion {
  usuario: Usuario | null
  cargando: boolean
  entrar: (credenciales: Credenciales) => Promise<Usuario>
  saliendo: boolean
  salir: () => Promise<void>
  salidaTerminada: () => void
}

const ContextoSesion = createContext<Sesion | null>(null)

// Guarda solo el id: evita pedir una renovación a quien nunca inició sesión (ese endpoint tiene
// límite por minuto) y avisa a las demás pestañas si la cuenta cambió.
const MARCA = "shopcart-sesion"

function recordarSesion(idUsuario: number | null) {
  try {
    if (idUsuario === null) localStorage.removeItem(MARCA)
    else localStorage.setItem(MARCA, String(idUsuario))
  } catch {
    // Sin almacenamiento la sesión dura lo que dure la pestaña.
  }
}

function habiaSesion() {
  try {
    return localStorage.getItem(MARCA) !== null
  } catch {
    return false
  }
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const consultas = useQueryClient()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(habiaSesion)
  const idActual = useRef<number | null>(null)
  const [saliendo, setSaliendo] = useState(false)

  useEffect(() => {
    idActual.current = usuario?.idUsuario ?? null
  }, [usuario])

  const limpiar = useCallback(() => {
    fijarToken(null)
    setUsuario(null)
    recordarSesion(null)
    consultas.clear()
  }, [consultas])

  useEffect(() => {
    alPerderSesion(limpiar)

    if (habiaSesion()) {
      reanudarSesion()
        .then(setUsuario)
        .catch(() => setUsuario(null))
        .finally(() => setCargando(false))
    }

    // Las pestañas comparten la cookie: si otra salió o cambió de cuenta, esta debe seguirla.
    const alCambiarOtraPestana = (evento: StorageEvent) => {
      if (evento.key !== MARCA) return
      if (evento.newValue === null) limpiar()
      else if (evento.newValue !== String(idActual.current)) {
        window.location.reload()
      }
    }
    window.addEventListener("storage", alCambiarOtraPestana)
    return () => window.removeEventListener("storage", alCambiarOtraPestana)
  }, [limpiar])

  const entrar = useCallback(
    async (credenciales: Credenciales) => {
      const sesion = await iniciarSesion(credenciales)
      consultas.clear()
      fijarToken(sesion.accessToken)
      recordarSesion(sesion.usuario.idUsuario)
      setUsuario(sesion.usuario)
      return sesion.usuario
    },
    [consultas]
  )

  const salir = useCallback(async () => {
    await esperarRenovacion()
    await esperarColaCarrito()
    await cerrarSesion()
    // Quien sale va a la tienda, no a /entrar: lo resuelve RutaProtegida y lo cierra LayoutTienda.
    setSaliendo(true)
    limpiar()
  }, [limpiar])

  const salidaTerminada = useCallback(() => setSaliendo(false), [])

  const valor = useMemo(
    () => ({ usuario, cargando, saliendo, entrar, salir, salidaTerminada }),
    [usuario, cargando, saliendo, entrar, salir, salidaTerminada]
  )

  return <ContextoSesion value={valor}>{children}</ContextoSesion>
}

export function useSesion() {
  const sesion = use(ContextoSesion)
  if (!sesion) throw new Error("useSesion requiere SesionProvider")
  return sesion
}
