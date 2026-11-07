import { describe, expect, it } from "vitest"

import { escribirFiltrosPedidos, leerFiltrosPedidos } from "./filtrosPedidos"

const leer = (texto: string) => leerFiltrosPedidos(new URLSearchParams(texto))

describe("filtros de Mis pedidos", () => {
  it("sin parámetros muestra la primera página de todos", () => {
    expect(leer("")).toEqual({ page: 1 })
  })

  it("lee estado y página", () => {
    expect(leer("estado=Pagado&page=3")).toEqual({ estado: "Pagado", page: 3 })
  })

  it.each([
    "estado=Inventado",
    "estado=",
    "page=abc",
    "page=0",
    "page=-1",
    "page=2.5",
  ])("ignora un valor inválido: %s", (texto) => {
    expect(leer(texto)).toEqual({ page: 1 })
  })

  it("no escribe los valores por defecto", () => {
    expect(escribirFiltrosPedidos({ page: 1 }).toString()).toBe("")
  })

  it("escribir y leer devuelve lo mismo", () => {
    const filtros = { estado: "Cancelado", page: 2 } as const
    expect(leerFiltrosPedidos(escribirFiltrosPedidos(filtros))).toEqual(filtros)
  })
})
