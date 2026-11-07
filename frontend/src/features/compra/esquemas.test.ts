import { describe, expect, it } from "vitest"

import { esquemaDireccion } from "./esquemas"

const BASE = {
  nombreRecibe: "Ana Pérez",
  telefono: "55551234",
  linea1: "6a avenida 1-23",
  linea2: "",
  zona: "",
  municipio: "Guatemala",
  departamento: "Guatemala",
  referencias: "",
}

const errorDe = (cambios: Partial<typeof BASE>, campo: string) =>
  esquemaDireccion
    .safeParse({ ...BASE, ...cambios })
    .error?.issues.find((i) => i.path[0] === campo)?.message

describe("esquemaDireccion", () => {
  it("los campos opcionales vacíos van como null, como espera el API", () => {
    expect(esquemaDireccion.parse(BASE)).toEqual({
      ...BASE,
      linea2: null,
      zona: null,
      referencias: null,
    })
  })

  it("la zona se envía como número", () => {
    expect(esquemaDireccion.parse({ ...BASE, zona: "10" }).zona).toBe(10)
  })

  it.each(["0", "26", "abc", "1.5"])("rechaza la zona %s", (zona) => {
    expect(errorDe({ zona }, "zona")).toBe("Zona de 1 a 25")
  })

  it("explica los obligatorios", () => {
    expect(errorDe({ nombreRecibe: " " }, "nombreRecibe")).toBe(
      "Escribe quién recibe"
    )
    expect(errorDe({ linea1: "" }, "linea1")).toBe(
      "Escribe la calle y el número"
    )
    expect(errorDe({ municipio: "" }, "municipio")).toBe("Escribe el municipio")
    expect(errorDe({ departamento: "" }, "departamento")).toBe(
      "Escribe el departamento"
    )
  })

  it("avisa de un teléfono incompleto", () => {
    expect(errorDe({ telefono: "123" }, "telefono")).toBe(
      "El teléfono debe tener al menos 8 dígitos"
    )
  })

  it("aplica los topes del API", () => {
    expect(errorDe({ linea1: "x".repeat(201) }, "linea1")).toBe(
      "Máximo 200 caracteres"
    )
  })
})
