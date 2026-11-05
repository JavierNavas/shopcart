import { describe, expect, it } from "vitest"

import { formatearPrecio } from "./formato"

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
