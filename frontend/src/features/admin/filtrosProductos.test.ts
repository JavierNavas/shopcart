import { describe, expect, it } from "vitest"

import {
  aConsultaProductos,
  escribirFiltrosProductos,
  leerFiltrosProductos,
  ORDEN_INICIAL_PRODUCTOS,
} from "./filtrosProductos"

const leer = (texto: string) => leerFiltrosProductos(new URLSearchParams(texto))

const INICIAL = { page: 1 }

describe("filtros de productos del panel", () => {
  it("sin parámetros deja el orden inicial del listado, en la primera página", () => {
    expect(leer("")).toEqual(INICIAL)
  })

  it("lee búsqueda, categoría, orden y página", () => {
    expect(leer("q=camisa&categoria=2&sort=precio&order=desc&page=3")).toEqual({
      q: "camisa",
      categoria: 2,
      sort: "precio",
      order: "desc",
      page: 3,
    })
  })

  it.each([
    "categoria=abc",
    "categoria=0",
    "sort=inventado",
    "order=x",
    "sort=precio",
    "order=desc",
    "page=abc",
    "q=%20%20",
  ])("ignora un valor inválido: %s", (texto) => {
    expect(leer(texto)).toEqual(INICIAL)
  })

  it("no escribe los valores por defecto", () => {
    expect(escribirFiltrosProductos(leer("")).toString()).toBe("")
  })

  it("el orden inicial es por nombre ascendente", () => {
    expect(ORDEN_INICIAL_PRODUCTOS).toEqual({ sort: "nombre", order: "asc" })
  })

  it("escribir y leer devuelve lo mismo", () => {
    const filtros = leer("q=a&categoria=1&sort=recientes&order=desc&page=2")

    expect(leerFiltrosProductos(escribirFiltrosProductos(filtros))).toEqual(
      filtros
    )
  })

  it("arma la consulta con el tamaño de página", () => {
    expect(aConsultaProductos(leer("q=a"))).toEqual({
      ...INICIAL,
      q: "a",
      pageSize: 20,
    })
  })
})
