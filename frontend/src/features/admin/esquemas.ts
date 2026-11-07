import { z } from "zod"

const tope = (maximo: number) => `Máximo ${maximo} caracteres`

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
export const esquemaCategoria = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre").max(100, tope(100)),
  descripcion: z
    .string()
    .trim()
    .max(500, tope(500))
    .transform((valor) => valor || null),
})

export type FormularioCategoria = z.input<typeof esquemaCategoria>
