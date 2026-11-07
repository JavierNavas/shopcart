import { describe, expect, it } from "vitest"

import { ESTADOS_PEDIDO } from "@/api/pedidos"

import {
  admiteDevolucion,
  operadorPuedeCancelar,
  siguienteEstado,
} from "./estadosPedido"

const quienes = (regla: (estado: (typeof ESTADOS_PEDIDO)[number]) => boolean) =>
  ESTADOS_PEDIDO.filter(regla)

describe("reglas del operador", () => {
  it("avanza por el camino normal y ahí termina", () => {
    expect(siguienteEstado("Pagado")).toBe("EnPreparacion")
    expect(siguienteEstado("EnPreparacion")).toBe("Despachado")
    expect(siguienteEstado("Despachado")).toBe("Entregado")
    expect(quienes((e) => siguienteEstado(e) !== undefined)).toHaveLength(3)
  })

  it("cancela solo lo que no se ha despachado y ya está pagado", () => {
    expect(quienes(operadorPuedeCancelar)).toEqual(["Pagado", "EnPreparacion"])
  })

  it("devuelve solo lo entregado", () => {
    expect(quienes(admiteDevolucion)).toEqual(["Entregado", "DevueltoParcial"])
  })
})
