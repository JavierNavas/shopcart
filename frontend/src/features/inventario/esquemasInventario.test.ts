import { describe, expect, it } from "vitest"

import { esquemaAjuste, esquemaEntrada } from "./esquemasInventario"

const mensaje = (
  esquema: typeof esquemaEntrada | typeof esquemaAjuste,
  datos: { cantidad: string; motivo: string }
) => esquema.safeParse(datos).error?.issues[0].message

describe("entrada", () => {
  it("convierte la cantidad y omite un motivo vacío", () => {
    expect(esquemaEntrada.parse({ cantidad: " 3 ", motivo: "  " })).toEqual({
      cantidad: 3,
    })
  })

  it("conserva el motivo escrito", () => {
    expect(esquemaEntrada.parse({ cantidad: "3", motivo: " F-1 " })).toEqual({
      cantidad: 3,
      motivo: "F-1",
    })
  })

  it.each(["0", "-1", "1.5", "abc"])("rechaza %s", (cantidad) => {
    expect(mensaje(esquemaEntrada, { cantidad, motivo: "" })).toBe(
      "Escribe un número entero mayor que cero"
    )
  })

  it("no acepta más que el tope del API", () => {
    expect(mensaje(esquemaEntrada, { cantidad: "1000001", motivo: "" })).toBe(
      "Máximo 1,000,000"
    )
  })
})

describe("ajuste", () => {
  it("acepta cantidades con signo", () => {
    expect(esquemaAjuste.parse({ cantidad: "-2", motivo: "Daño" })).toEqual({
      cantidad: -2,
      motivo: "Daño",
    })
    expect(esquemaAjuste.parse({ cantidad: "+2", motivo: "Conteo" })).toEqual({
      cantidad: 2,
      motivo: "Conteo",
    })
  })

  it("exige motivo", () => {
    expect(mensaje(esquemaAjuste, { cantidad: "-2", motivo: "  " })).toBe(
      "Escribe el motivo"
    )
  })

  it("rechaza cero, decimales y texto", () => {
    expect(mensaje(esquemaAjuste, { cantidad: "0", motivo: "x" })).toBe(
      "La cantidad no puede ser cero"
    )
    expect(mensaje(esquemaAjuste, { cantidad: "1.5", motivo: "x" })).toBe(
      "Escribe un número entero, con signo menos para restar"
    )
  })

  it("no acepta más que el tope del API", () => {
    expect(mensaje(esquemaAjuste, { cantidad: "-1000001", motivo: "x" })).toBe(
      "Máximo 1,000,000"
    )
  })

  it("limita el motivo a 250 caracteres", () => {
    expect(
      mensaje(esquemaAjuste, { cantidad: "1", motivo: "a".repeat(251) })
    ).toBe("Máximo 250 caracteres")
  })
})
