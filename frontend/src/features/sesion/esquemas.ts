import { z } from "zod"

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
export const esquemaAcceso = z.object({
  correo: z.string().trim().min(1, "Escribe tu correo"),
  contrasena: z.string().min(1, "Escribe tu contraseña"),
})

export const esquemaRegistro = z.object({
  nombres: z.string().trim().min(1, "Escribe tus nombres").max(100),
  apellidos: z.string().trim().min(1, "Escribe tus apellidos").max(100),
  correo: z.email("Escribe un correo válido").max(254),
  contrasena: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "La contraseña es demasiado larga")
    .regex(/[A-ZÁÉÍÓÚÑ]/, "Incluye al menos una letra mayúscula")
    .regex(/[a-záéíóúñ]/, "Incluye al menos una letra minúscula")
    .regex(/[0-9]/, "Incluye al menos un número"),
})

export type DatosAcceso = z.infer<typeof esquemaAcceso>
export type DatosRegistroForm = z.infer<typeof esquemaRegistro>
