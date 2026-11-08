import { describe, expect, it } from "vitest"

import {
  aConsultaExistencias,
  escribirFiltrosInventario,
  leerFiltrosInventario,
} from "./filtrosInventario"

const leer = (texto: string) =>
  leerFiltrosInventario(new URLSearchParams(texto))

describe("filtros de inventario", () => {
  it("sin parámetros muestra la primera página completa", () => {
    expect(leer("")).toEqual({ soloAgotados: false, page: 1 })
  })

  it("lee búsqueda, agotados y página", () => {
    expect(leer("q=CAM&agotados=1&page=3")).toEqual({
      q: "CAM",
      soloAgotados: true,
      page: 3,
    })
  })

  it("solo acepta el orden de las columnas que se muestran", () => {
    expect(leer("sort=existenciaDisponible&order=desc")).toMatchObject({
      sort: "existenciaDisponible",
      order: "desc",
    })
    expect(leer("sort=sku&order=desc")).toEqual({
      soloAgotados: false,
      page: 1,
    })
  })

  it("ignora lo que no es válido", () => {
    expect(leer("q=%20%20&agotados=x&page=abc")).toEqual({
      soloAgotados: false,
      page: 1,
    })
  })

  it("corta una búsqueda más larga que el tope del API", () => {
    expect(leer(`q=${"a".repeat(150)}`).q).toHaveLength(100)
  })

  it("la URL solo lleva lo que se aparta del valor inicial", () => {
    expect(
      escribirFiltrosInventario({ soloAgotados: false, page: 1 }).toString()
    ).toBe("")
    expect(
      escribirFiltrosInventario({
        q: "CAM",
        soloAgotados: true,
        page: 2,
      }).toString()
    ).toBe("q=CAM&agotados=1&page=2")
  })

  it("convierte los filtros en la consulta del API", () => {
    expect(
      aConsultaExistencias({ q: "CAM", soloAgotados: true, page: 2 })
    ).toEqual({
      busqueda: "CAM",
      soloAgotados: true,
      page: 2,
      pageSize: 20,
    })
  })
})
