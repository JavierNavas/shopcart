import { describe, expect, it } from "vitest"

import {
  aConsultaPedidos,
  escribirFiltrosOperacion,
  hayFiltros,
  leerFiltrosOperacion,
  PEDIDOS_POR_PAGINA,
} from "./filtrosOperacion"

const leer = (texto: string) => leerFiltrosOperacion(new URLSearchParams(texto))

describe("leerFiltrosOperacion", () => {
  it("lee todos los filtros", () => {
    expect(
      leer("estado=Pagado&desde=2026-11-01&hasta=2026-11-07&idCliente=5&page=2")
    ).toEqual({
      estado: "Pagado",
      desde: "2026-11-01",
      hasta: "2026-11-07",
      idCliente: 5,
      page: 2,
    })
  })

  it("ignora lo que no es válido", () => {
    expect(
      leer("estado=Nada&desde=ayer&hasta=2026-13-40&idCliente=-1&page=abc")
    ).toEqual({ page: 1 })
  })

  it("ignora una fecha que no existe en el calendario", () => {
    expect(leer("desde=2026-02-30").desde).toBeUndefined()
  })

  it("acepta el primer día de 1970, cuyo instante es cero", () => {
    expect(leer("desde=1970-01-01").desde).toBe("1970-01-01")
  })

  it("ignora el último día posible: su día siguiente ya no cabe en el formato", () => {
    expect(leer("hasta=9999-12-31").hasta).toBeUndefined()
  })

  it("descarta el final si queda antes del inicio", () => {
    expect(leer("desde=2026-11-07&hasta=2026-11-01")).toEqual({
      desde: "2026-11-07",
      page: 1,
    })
  })
})

describe("escribirFiltrosOperacion", () => {
  it("omite la primera página y lo vacío", () => {
    expect(escribirFiltrosOperacion({ page: 1 }).toString()).toBe("")
  })

  it("lo que escribe se lee igual", () => {
    const filtros = {
      estado: "Entregado" as const,
      desde: "2026-11-01",
      hasta: "2026-11-02",
      idCliente: 9,
      page: 3,
    }
    expect(leerFiltrosOperacion(escribirFiltrosOperacion(filtros))).toEqual(
      filtros
    )
  })
})

describe("aConsultaPedidos", () => {
  it("usa el día de la tienda e incluye el último día", () => {
    expect(
      aConsultaPedidos({ desde: "2026-11-01", hasta: "2026-11-30", page: 1 })
    ).toEqual({
      desde: "2026-11-01T00:00:00-06:00",
      hasta: "2026-12-01T00:00:00-06:00",
      page: 1,
      pageSize: PEDIDOS_POR_PAGINA,
    })
  })

  it("cruza el fin de año", () => {
    expect(aConsultaPedidos({ hasta: "2026-12-31", page: 1 }).hasta).toBe(
      "2027-01-01T00:00:00-06:00"
    )
  })
})

describe("hayFiltros", () => {
  it("la página no cuenta como filtro", () => {
    expect(hayFiltros({ page: 4 })).toBe(false)
    expect(hayFiltros({ idCliente: 1, page: 1 })).toBe(true)
  })
})

describe("orden de los pedidos", () => {
  it("el orden no cuenta como filtro activo", () => {
    expect(hayFiltros({ page: 1, sort: "total", order: "desc" })).toBe(false)
  })
})
