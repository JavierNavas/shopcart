import { describe, expect, it } from "vitest"

import { escribirOrden, leerOrden } from "./ordenUrl"

const CAMPOS = ["total", "creadoEn"] as const
const leer = (texto: string) => leerOrden(new URLSearchParams(texto), CAMPOS)

describe("orden en la URL", () => {
  it("sin parámetros deja el orden natural del listado", () => {
    expect(leer("")).toEqual({})
  })

  it("lee un campo y una dirección válidos", () => {
    expect(leer("sort=total&order=asc")).toEqual({
      sort: "total",
      order: "asc",
    })
  })

  it("ignora un campo que no se puede ordenar", () => {
    expect(leer("sort=hashContrasena&order=asc")).toEqual({})
  })

  it("ignora una dirección inválida o ausente", () => {
    expect(leer("sort=total&order=lado")).toEqual({})
    expect(leer("sort=total")).toEqual({})
  })

  it("escribe el orden solo si se eligió", () => {
    const vacio = new URLSearchParams()
    escribirOrden(vacio, {})
    expect(vacio.toString()).toBe("")

    const elegido = new URLSearchParams("page=2")
    escribirOrden(elegido, { sort: "total", order: "desc" })
    expect(elegido.toString()).toBe("page=2&sort=total&order=desc")
  })
})
