import { z } from "zod"

const MAXIMO = 1_000_000
const MENSAJE_TOPE = "Máximo 1,000,000"
const MENSAJE_MOTIVO = "Máximo 250 caracteres"

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
const textoCantidad = z.string().trim().min(1, "Escribe la cantidad")

const motivo = z.string().trim().max(250, MENSAJE_MOTIVO)

export const esquemaEntrada = z.object({
  cantidad: textoCantidad
    .refine(
      (valor) => /^0*[1-9]\d*$/.test(valor),
      "Escribe un número entero mayor que cero"
    )
    .transform(Number)
    .refine((valor) => valor <= MAXIMO, MENSAJE_TOPE),
  motivo: motivo.transform((valor) => valor || undefined),
})

export const esquemaAjuste = z.object({
  cantidad: textoCantidad
    .regex(
      /^[+-]?\d+$/,
      "Escribe un número entero, con signo menos para restar"
    )
    .transform(Number)
    .refine((valor) => valor !== 0, "La cantidad no puede ser cero")
    .refine((valor) => Math.abs(valor) <= MAXIMO, MENSAJE_TOPE),
  motivo: motivo.min(1, "Escribe el motivo"),
})

export type FormularioMovimiento = z.input<typeof esquemaEntrada>
