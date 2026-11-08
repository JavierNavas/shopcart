import { describe, expect, it } from "vitest"

import type { LineaPedido } from "@/api/pedidos"

import {
  esquemaDevolucion,
  lineasDevolvibles,
  restanteDe,
} from "./esquemaDevolucion"

const linea = (
  idPedidoDetalle: number,
  cantidad: number,
  cantidadDevuelta = 0
) => ({ idPedidoDetalle, cantidad, cantidadDevuelta }) as LineaPedido

const validar = (
  lineas: LineaPedido[],
  cantidades: string[],
  motivo = "Roto"
) => esquemaDevolucion(lineas).safeParse({ motivo, cantidades })

describe("lineasDevolvibles", () => {
  it("deja fuera lo ya devuelto por completo", () => {
    expect(
      lineasDevolvibles([linea(1, 2, 2), linea(2, 3, 1)]).map(restanteDe)
    ).toEqual([2])
  })
})

describe("esquemaDevolucion", () => {
  it("envía solo las líneas con unidades", () => {
    const resultado = validar([linea(1, 2), linea(2, 3)], ["", "2"])
    expect(resultado.data).toEqual({
      motivo: "Roto",
      lineas: [{ idPedidoDetalle: 2, cantidad: 2 }],
    })
  })

  it("exige al menos una unidad", () => {
    const resultado = validar([linea(1, 2)], ["0"])
    expect(resultado.error?.issues[0].message).toBe(
      "Indica al menos una unidad"
    )
    // Depende de todas las líneas, no de la primera.
    expect(resultado.error?.issues[0].path).toEqual(["cantidades"])
  })

  it("limita cada línea a lo que queda por devolver", () => {
    const resultado = validar([linea(1, 3, 2)], ["2"])
    expect(resultado.error?.issues[0].path).toEqual(["cantidades", 0])
    expect(resultado.error?.issues[0].message).toBe(
      "Escribe un entero de 0 a 1"
    )
  })

  it("rechaza negativos, decimales y texto", () => {
    for (const cantidad of ["-1", "1.5", "dos"]) {
      expect(validar([linea(1, 5)], [cantidad]).success).toBe(false)
    }
  })

  it("exige motivo y respeta el máximo del API", () => {
    expect(validar([linea(1, 1)], ["1"], "   ").success).toBe(false)
    expect(validar([linea(1, 1)], ["1"], "x".repeat(251)).success).toBe(false)
  })
})
