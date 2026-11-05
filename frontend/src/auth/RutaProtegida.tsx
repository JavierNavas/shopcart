import { Navigate, Outlet, useLocation } from "react-router"

import type { Rol } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { Cargando } from "@/components/comunes/Cargando"
import { SinPermiso } from "@/components/layout/SinPermiso"

export function RutaProtegida({ roles }: { roles?: Rol[] }) {
  const { usuario, cargando } = useSesion()
  const ubicacion = useLocation()

  if (cargando) return <Cargando />
  if (!usuario) {
    return (
      <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />
    )
  }
  if (roles && !roles.includes(usuario.rol)) return <SinPermiso />
  return <Outlet />
}
