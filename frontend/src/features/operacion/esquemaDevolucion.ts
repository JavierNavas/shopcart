import { z } from "zod"

import type { DatosDevolucion, LineaPedido } from "@/api/pedidos"

type LineaDevolvible = Pick<
  LineaPedido,
  "idPedidoDetalle" | "cantidad" | "cantidadDevuelta"
>

export interface FormularioDevolucion {
  motivo: string
  /** Una por línea devolvible, en el mismo orden; vacío significa que no se devuelve. */
  cantidades: string[]
}

export const restanteDe = (linea: LineaDevolvible) =>
  linea.cantidad - linea.cantidadDevuelta

export const lineasDevolvibles = <Linea extends LineaDevolvible>(
  lineas: Linea[]
) => lineas.filter((linea) => restanteDe(linea) > 0)

/** Ayuda a corregir antes de enviar: quien decide lo que queda por devolver es la base. */
export function esquemaDevolucion(lineas: LineaDevolvible[]) {
  return z
    .object({
      motivo: z
        .string()
        .trim()
        .min(1, "Indica el motivo")
        .max(250, "Máximo 250 caracteres"),
      cantidades: z.array(z.string().trim()).superRefine((cantidades, ctx) => {
        const invalidas = cantidades.flatMap((texto, indice) => {
          const maximo = restanteDe(lineas[indice])
          const valida = /^\d*$/.test(texto) && Number(texto) <= maximo
          return valida ? [] : [{ indice, maximo }]
        })
        invalidas.forEach(({ indice, maximo }) =>
          ctx.addIssue({
            code: "custom",
            path: [indice],
            message: `Escribe un entero de 0 a ${maximo}`,
          })
        )
        if (invalidas.length === 0 && !cantidades.some(Number)) {
          // Es de todo el pedido, no de una línea.
          ctx.addIssue({
            code: "custom",
            message: "Indica al menos una unidad",
          })
        }
      }),
    })
    .transform(({ motivo, cantidades }): DatosDevolucion => ({
      motivo,
      lineas: cantidades.flatMap((texto, indice) =>
        Number(texto) > 0
          ? [
              {
                idPedidoDetalle: lineas[indice].idPedidoDetalle,
                cantidad: Number(texto),
              },
            ]
          : []
      ),
    }))
}
