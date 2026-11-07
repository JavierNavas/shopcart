import { mensajeDeError } from "@/api/errores"
import { toast } from "@/components/ui/toast"

export const avisarFallo = (error: unknown) =>
  toast.add({
    title: "No se pudo guardar",
    description: mensajeDeError(error),
    type: "error",
  })
