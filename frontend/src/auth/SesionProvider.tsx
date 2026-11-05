import { useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { alPerderSesion, fijarToken, renovarSesion } from "@/api/cliente"
import {
  cerrarSesion,
  crearCuenta,
  iniciarSesion,
  obtenerPerfil,
  type Credenciales,
  type DatosRegistro,
  type Usuario,
} from "@/api/sesion"

interface Sesion {
  usuario: Usuario | null
  cargando: boolean
  entrar: (credenciales: Credenciales) => Promise<Usuario>
  registrar: (datos: DatosRegistro) => Promise<Usuario>
  salir: () => Promise<void>
}

const ContextoSesion = createContext<Sesion | null>(null)

// Marca sin datos: solo evita pedir una renovación a quien nunca inició sesión,
// porque ese endpoint tiene límite de intentos por minuto.
const MARCA = "shopcart-hay-sesion"

function recordarSesion(activa: boolean) {
  try {
    if (activa) localStorage.setItem(MARCA, "1")
    else localStorage.removeItem(MARCA)
  } catch {
    // Sin almacenamiento la sesión dura lo que dure la pestaña.
  }
}

function habiaSesion() {
  try {
    return localStorage.getItem(MARCA) === "1"
  } catch {
    return false
  }
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const consultas = useQueryClient()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(habiaSesion)

  const limpiar = useCallback(() => {
    fijarToken(null)
    setUsuario(null)
    recordarSesion(false)
    consultas.clear()
  }, [consultas])

  useEffect(() => {
    alPerderSesion(limpiar)

    if (habiaSesion()) {
      renovarSesion()
        .then(obtenerPerfil)
        .then(setUsuario)
        .catch(() => setUsuario(null))
        .finally(() => setCargando(false))
    }

    // Cerrar sesión en una pestaña la cierra en las demás.
    const alCambiarOtraPestana = (evento: StorageEvent) => {
      if (evento.key === MARCA && evento.newValue === null) limpiar()
    }
    window.addEventListener("storage", alCambiarOtraPestana)
    return () => window.removeEventListener("storage", alCambiarOtraPestana)
  }, [limpiar])

  const entrar = useCallback(
    async (credenciales: Credenciales) => {
      const sesion = await iniciarSesion(credenciales)
      consultas.clear()
      fijarToken(sesion.accessToken)
      recordarSesion(true)
      setUsuario(sesion.usuario)
      return sesion.usuario
    },
    [consultas]
  )

  const registrar = useCallback(
    async (datos: DatosRegistro) => {
      await crearCuenta(datos)
      return entrar({ correo: datos.correo, contrasena: datos.contrasena })
    },
    [entrar]
  )

  const salir = useCallback(async () => {
    try {
      await cerrarSesion()
    } finally {
      limpiar()
    }
  }, [limpiar])

  const valor = useMemo(
    () => ({ usuario, cargando, entrar, registrar, salir }),
    [usuario, cargando, entrar, registrar, salir]
  )

  return <ContextoSesion value={valor}>{children}</ContextoSesion>
}

export function useSesion() {
  const sesion = use(ContextoSesion)
  if (!sesion) throw new Error("useSesion requiere SesionProvider")
  return sesion
}
