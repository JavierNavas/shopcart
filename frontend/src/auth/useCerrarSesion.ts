import { toast } from "sonner"

import { mensajeDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"

export function useCerrarSesion() {
  const { salir } = useSesion()

  return async () => {
    try {
      await salir()
    } catch (error) {
      toast.error(`No se pudo cerrar la sesión. ${mensajeDeError(error)}`)
    }
  }
}
