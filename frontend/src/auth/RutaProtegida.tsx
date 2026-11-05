import { Navigate, Outlet, useLocation } from "react-router"

import type { Rol } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { Cargando } from "@/components/comunes/Cargando"
import { SinPermiso } from "@/components/layout/SinPermiso"

export function RutaProtegida({ roles }: { roles?: Rol[] }) {
  const { usuario, cargando, saliendo } = useSesion()
  const ubicacion = useLocation()

  if (cargando) return <Cargando />
  if (saliendo) return <Navigate to="/" replace />
  if (!usuario) {
    return (
      <Navigate
        to="/entrar"
        replace
        state={{ desde: ubicacion.pathname + ubicacion.search }}
      />
    )
  }
  if (roles && !roles.includes(usuario.rol)) return <SinPermiso />
  return <Outlet />
}
