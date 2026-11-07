import { describe, expect, it } from "vitest"

import { formatearCantidad, leerPaginaKardex } from "./filtrosKardex"

describe("kardex", () => {
  it("lee la página y descarta lo inválido", () => {
    expect(leerPaginaKardex(new URLSearchParams("page=3"))).toBe(3)
    expect(leerPaginaKardex(new URLSearchParams("page=abc"))).toBe(1)
    expect(leerPaginaKardex(new URLSearchParams(""))).toBe(1)
  })

  it("una cantidad siempre lleva su signo", () => {
    expect(formatearCantidad(3)).toBe("+3")
    expect(formatearCantidad(-2)).toBe("-2")
  })
})
