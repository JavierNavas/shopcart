import { mensajeDeError } from "@/api/errores"
import { toast } from "@/components/ui/toast"

export const avisarFallo = (error: unknown, title = "No se pudo guardar") =>
  toast.add({
    title,
    description: mensajeDeError(error),
    type: "error",
  })
