import { useNavigate } from "react-router"

import { crearCuenta, type DatosRegistro } from "@/api/sesion"
import { destinoTrasEntrar } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"

export const AVISO_CUENTA_CREADA =
  "Tu cuenta ya está creada. Entra con tu correo y contraseña."

/** Crear la cuenta y entrar son dos pasos: si falla el segundo, la cuenta ya existe. */
export function useRegistro(desde?: string) {
  const { entrar } = useSesion()
  const navegar = useNavigate()

  return async (datos: DatosRegistro) => {
    await crearCuenta(datos)
    try {
      const { rol } = await entrar(datos)
      await navegar(destinoTrasEntrar(rol, desde), { replace: true })
    } catch {
      await navegar("/entrar", {
        replace: true,
        state: { desde, aviso: AVISO_CUENTA_CREADA },
      })
    }
  }
}
