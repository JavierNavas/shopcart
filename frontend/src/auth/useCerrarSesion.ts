import { mensajeDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"
import { toast } from "@/components/ui/toast"

export function useCerrarSesion() {
  const { salir } = useSesion()

  return async () => {
    try {
      await salir()
    } catch (error) {
      toast.add({
        title: "No se pudo cerrar la sesión",
        description: mensajeDeError(error),
        type: "error",
      })
    }
  }
}
