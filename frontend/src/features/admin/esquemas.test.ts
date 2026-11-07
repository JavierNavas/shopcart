import { describe, expect, it } from "vitest"

import { esquemaCategoria } from "./esquemas"

describe("formulario de categoría", () => {
  it("recorta el nombre y deja sin descripción lo que viene vacío", () => {
    expect(
      esquemaCategoria.parse({ nombre: "  Ropa  ", descripcion: "   " })
    ).toEqual({ nombre: "Ropa", descripcion: null })
  })

  it.each([
    ["", "Escribe el nombre"],
    ["   ", "Escribe el nombre"],
    ["a".repeat(101), "Máximo 100 caracteres"],
  ])("rechaza el nombre %j", (nombre, mensaje) => {
    const resultado = esquemaCategoria.safeParse({ nombre, descripcion: "" })

    expect(resultado.error?.issues[0].message).toBe(mensaje)
  })

  it("limita la descripción como el API", () => {
    const resultado = esquemaCategoria.safeParse({
      nombre: "Ropa",
      descripcion: "a".repeat(501),
    })

    expect(resultado.error?.issues[0].message).toBe("Máximo 500 caracteres")
  })
})
