import { describe, expect, it } from "vitest"

import { aConsulta, escribirFiltros, leerFiltros } from "./filtros"

const leer = (url: string) => leerFiltros(new URLSearchParams(url))

describe("leerFiltros", () => {
  it("sin parámetros usa los valores por defecto", () => {
    expect(leer("")).toEqual({
      disponibles: false,
      orden: "nombre-asc",
      page: 1,
    })
  })

  it("lee todos los filtros válidos", () => {
    expect(
      leer(
        "q=tenis&categoria=2&precioMin=100&precioMax=200.50&disponibles=1&orden=precio-desc&page=3"
      )
    ).toEqual({
      q: "tenis",
      categoria: 2,
      precioMin: 100,
      precioMax: 200.5,
      disponibles: true,
      orden: "precio-desc",
      page: 3,
    })
  })

  it.each([
    "page=abc",
    "page=0",
    "page=-2",
    "page=1.5",
    "page=99999999",
    "categoria=abc",
    "categoria=0",
    "categoria=99999999999",
    "precioMin=abc",
    "precioMin=-1",
    "precioMax=Infinity",
    "precioMax=",
    "orden=inventado",
    "disponibles=talvez",
    "q=",
    "q=%20%20",
  ])("ignora el valor inválido %s", (url) => {
    expect(leer(url)).toEqual(leer(""))
  })

  it("recorta el texto al máximo que acepta el API", () => {
    expect(leer(`q=${"a".repeat(150)}`).q).toHaveLength(100)
  })

  it("descarta el tope si queda por debajo del mínimo", () => {
    const filtros = leer("precioMin=200&precioMax=100")

    expect(filtros.precioMin).toBe(200)
    expect(filtros.precioMax).toBeUndefined()
  })
})

describe("escribirFiltros", () => {
  it("omite los valores por defecto para dejar la URL limpia", () => {
    expect(escribirFiltros(leer("")).toString()).toBe("")
  })

  it("la ida y vuelta conserva los filtros", () => {
    const filtros = leer(
      "q=tenis&categoria=2&precioMin=100&disponibles=1&orden=recientes-desc&page=2"
    )

    expect(leerFiltros(escribirFiltros(filtros))).toEqual(filtros)
  })
})

describe("aConsulta", () => {
  it("traduce el orden a los campos del API", () => {
    expect(aConsulta(leer("orden=precio-desc&page=2"))).toMatchObject({
      sort: "precio",
      order: "desc",
      page: 2,
    })
  })

  it("no envía disponibles si no se pidió", () => {
    expect(aConsulta(leer(""))).not.toHaveProperty("disponibles")
    expect(aConsulta(leer("disponibles=1")).disponibles).toBe(true)
  })
})
