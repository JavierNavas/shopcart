import { describe, expect, it } from "vitest"

import {
  aConsultaUsuarios,
  escribirFiltrosUsuarios,
  leerFiltrosUsuarios,
  USUARIOS_POR_PAGINA,
} from "./filtrosUsuarios"

const leer = (texto: string) => leerFiltrosUsuarios(new URLSearchParams(texto))
const BASE = { sort: "creadoEn", order: "desc", page: 1 }

describe("filtros de usuarios", () => {
  it("por omisión muestra los más recientes", () => {
    expect(leer("")).toEqual(BASE)
  })

  it("lee los filtros válidos", () => {
    expect(
      leer("q=ana&rol=ADMIN&activo=false&sort=correo&order=asc&page=2")
    ).toEqual({
      q: "ana",
      rol: "ADMIN",
      activo: false,
      sort: "correo",
      order: "asc",
      page: 2,
    })
  })

  it("ignora lo inválido", () => {
    expect(leer("rol=X&activo=quizas&sort=clave&order=x&page=0")).toEqual(BASE)
  })

  it("no escribe los valores por omisión", () => {
    expect(
      escribirFiltrosUsuarios({
        sort: "creadoEn",
        order: "desc",
        page: 1,
      }).toString()
    ).toBe("")
  })

  it("conserva activo=false, que no es un valor vacío", () => {
    expect(
      leerFiltrosUsuarios(
        escribirFiltrosUsuarios({
          activo: false,
          sort: "creadoEn",
          order: "desc",
          page: 1,
        })
      ).activo
    ).toBe(false)
  })

  it("traduce a lo que pide el API", () => {
    expect(
      aConsultaUsuarios({
        q: "ana",
        activo: true,
        sort: "nombres",
        order: "asc",
        page: 3,
      })
    ).toEqual({
      busqueda: "ana",
      activo: true,
      sort: "nombres",
      order: "asc",
      page: 3,
      pageSize: USUARIOS_POR_PAGINA,
    })
  })
})
