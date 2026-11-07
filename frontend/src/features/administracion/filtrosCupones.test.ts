import { describe, expect, it } from "vitest"

import {
  aConsultaCupones,
  CUPONES_POR_PAGINA,
  escribirFiltrosCupones,
  leerFiltrosCupones,
} from "./filtrosCupones"

const leer = (texto: string) => leerFiltrosCupones(new URLSearchParams(texto))

describe("filtros de cupones", () => {
  it("por omisión muestra la primera página sin filtros", () => {
    expect(leer("")).toEqual({ page: 1 })
  })

  it("lee los filtros válidos, también activo=false", () => {
    expect(leer("q=ahorra&activo=false&page=3")).toEqual({
      q: "ahorra",
      activo: false,
      page: 3,
    })
  })

  it("ignora lo que no es válido", () => {
    expect(leer("activo=quizas&page=abc&q=%20%20")).toEqual({ page: 1 })
  })

  it("no escribe los valores por omisión", () => {
    expect(escribirFiltrosCupones({ page: 1 }).toString()).toBe("")
  })

  it("conserva activo=false y la página al escribir", () => {
    expect(escribirFiltrosCupones({ activo: false, page: 2 }).toString()).toBe(
      "activo=false&page=2"
    )
  })

  it("arma la consulta del API", () => {
    expect(aConsultaCupones({ q: "ahorra", page: 2 })).toEqual({
      q: "ahorra",
      page: 2,
      pageSize: CUPONES_POR_PAGINA,
    })
  })
})
