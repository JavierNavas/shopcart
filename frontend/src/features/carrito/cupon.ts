import { z } from "zod"

// Mismo tope del API: aquí solo adelanta el aviso; quien decide si el cupón sirve es el servidor.
export const esquemaCupon = z.object({
  codigo: z
    .string()
    .trim()
    .min(1, "Escribe el código del cupón")
    .max(30, "El código es demasiado largo"),
})

export type DatosCupon = z.infer<typeof esquemaCupon>

const PROBLEMAS: Record<string, string> = {
  CUPON_INVALIDO: "Este cupón ya no está activo.",
  CUPON_NO_VIGENTE: "Este cupón todavía no está vigente.",
  CUPON_VENCIDO: "Este cupón venció.",
  CUPON_AGOTADO: "Este cupón ya alcanzó su límite de usos.",
  CUPON_LIMITE_CLIENTE: "Ya usaste este cupón el máximo de veces.",
  CUPON_MONTO_MINIMO: "Tu compra no llega al mínimo de este cupón.",
  CUPON_SIN_PRODUCTOS: "Ningún producto del carrito entra en este cupón.",
}

/** El carrito solo trae el código del problema: el mensaje detallado es del rechazo al aplicar. */
export const mensajeProblemaCupon = (problema: string) =>
  PROBLEMAS[problema] ?? "Este cupón no aplica a tu carrito."
