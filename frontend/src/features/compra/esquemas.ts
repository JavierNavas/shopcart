import { z } from "zod"

const tope = (maximo: number) => `Máximo ${maximo} caracteres`

const obligatorio = (maximo: number, mensaje: string) =>
  z.string().trim().min(1, mensaje).max(maximo, tope(maximo))

const opcional = (maximo: number) =>
  z
    .string()
    .trim()
    .max(maximo, tope(maximo))
    .transform((valor) => valor || null)

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
export const esquemaDireccion = z.object({
  nombreRecibe: obligatorio(150, "Escribe quién recibe"),
  telefono: z
    .string()
    .trim()
    .regex(
      /^[0-9][0-9 +-]{7,19}$/,
      "El teléfono debe tener al menos 8 dígitos"
    ),
  linea1: obligatorio(200, "Escribe la calle y el número"),
  linea2: opcional(200),
  zona: z
    .string()
    .trim()
    .refine(
      (valor) =>
        valor === "" ||
        (/^\d{1,2}$/.test(valor) && Number(valor) >= 1 && Number(valor) <= 25),
      "Zona de 1 a 25"
    )
    .transform((valor) => (valor === "" ? null : Number(valor))),
  municipio: obligatorio(80, "Escribe el municipio"),
  departamento: obligatorio(50, "Escribe el departamento"),
  referencias: opcional(250),
})

// El API solo recibe estos 4 dígitos: el número completo nunca pasa por la aplicación.
export const esquemaPago = z.object({
  ultimosDigitos: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Escribe los últimos 4 dígitos"),
})

export type DatosFormularioPago = z.infer<typeof esquemaPago>
export type FormularioDireccion = z.input<typeof esquemaDireccion>
