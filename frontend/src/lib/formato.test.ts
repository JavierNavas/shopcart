import { describe, expect, it } from "vitest"

import { contarArticulos, contarProductos, formatearPrecio } from "./formato"

describe("contarArticulos", () => {
  it("concuerda con la cantidad", () => {
    expect(contarArticulos(1)).toBe("1 artículo")
    expect(contarArticulos(3)).toBe("3 artículos")
  })
})

describe("contarProductos", () => {
  it.each([
    [0, "0 productos"],
    [1, "1 producto"],
    [18, "18 productos"],
  ])("%d se muestra como %s", (cantidad, texto) => {
    expect(contarProductos(cantidad)).toBe(texto)
  })
})

describe("formatearPrecio", () => {
  it.each([
    [149.9, "Q149.90"],
    [0, "Q0.00"],
    [1299.9, "Q1,299.90"],
    [1000000, "Q1,000,000.00"],
  ])("%d se muestra como %s", (monto, texto) => {
    expect(formatearPrecio(monto)).toBe(texto)
  })
})
