import { describe, expect, it } from "vitest"

import {
  escribirOrden,
  hayFiltros,
  leerOrden,
  ordenMostrado,
  soloOrden,
} from "./ordenUrl"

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

describe("orden frente a filtros", () => {
  it("el orden y la página no cuentan como filtros", () => {
    expect(hayFiltros({ page: 2, sort: "total", order: "desc" })).toBe(false)
    expect(hayFiltros({ page: 1, estado: "Pagado" })).toBe(true)
  })

  it("separa el orden elegido del resto de filtros", () => {
    const conOrden = {
      sort: "total",
      order: "desc",
      estado: "Pagado",
      page: 3,
    } as const

    expect(soloOrden(conOrden)).toEqual({ sort: "total", order: "desc" })
    expect(soloOrden({ sort: "total" })).toEqual({})
  })
})

describe("orden que muestra la tabla", () => {
  const INICIAL = { sort: "creadoEn", order: "desc" } as const

  it("sin orden elegido muestra el inicial del listado", () => {
    expect(ordenMostrado({}, INICIAL)).toEqual({
      columna: "creadoEn",
      direccion: "desc",
    })
  })

  it("con orden elegido muestra ese", () => {
    expect(ordenMostrado({ sort: "total", order: "asc" }, INICIAL)).toEqual({
      columna: "total",
      direccion: "asc",
    })
  })
})
