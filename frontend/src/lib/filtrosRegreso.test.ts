import { describe, expect, it } from "vitest"

import { filtrosDeRegreso } from "./filtrosRegreso"

describe("filtros de regreso", () => {
  it("devuelve los filtros que dejó la lista", () => {
    expect(filtrosDeRegreso({ filtros: "?q=CAM" })).toBe("?q=CAM")
  })

  it("sin estado válido vuelve a la lista sin filtros", () => {
    expect(filtrosDeRegreso(null)).toBe("")
    expect(filtrosDeRegreso({ filtros: 3 })).toBe("")
  })
})
