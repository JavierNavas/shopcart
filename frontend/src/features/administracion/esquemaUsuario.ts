import { z } from "zod"

import { ROLES } from "@/auth/roles"
import { esquemaRegistro } from "@/features/sesion/esquemas"

export const esquemaUsuario = esquemaRegistro.extend({
  nombres: z.string().trim().min(1, "Escribe los nombres").max(100),
  apellidos: z.string().trim().min(1, "Escribe los apellidos").max(100),
  rol: z.enum(ROLES),
})

export type FormularioUsuario = z.infer<typeof esquemaUsuario>
