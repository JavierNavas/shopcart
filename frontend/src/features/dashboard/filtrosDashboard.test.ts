import { describe, expect, it } from "vitest"

import {
  etiquetaPeriodo,
  escribirFiltrosDashboard,
  leerFiltrosDashboard,
  periodoDe,
} from "./filtrosDashboard"

const leer = (texto: string) => leerFiltrosDashboard(new URLSearchParams(texto))
const HOY = "2026-11-07"

describe("filtros del dashboard", () => {
  it("por omisión agrupa por día en la primera página", () => {
    expect(leer("")).toEqual({ agrupacion: "DIA", page: 1 })
  })

  it("lee los filtros válidos", () => {
    expect(
      leer("desde=2026-10-01&hasta=2026-10-31&agrupacion=MES&page=2")
    ).toEqual({
      desde: "2026-10-01",
      hasta: "2026-10-31",
      agrupacion: "MES",
      page: 2,
    })
  })

  it("ignora lo que no es válido", () => {
    expect(leer("desde=ayer&agrupacion=ANIO&page=abc")).toEqual({
      agrupacion: "DIA",
      page: 1,
    })
  })

  it("ignora un fin anterior al inicio", () => {
    expect(leer("desde=2026-11-10&hasta=2026-11-01")).toEqual({
      desde: "2026-11-10",
      agrupacion: "DIA",
      page: 1,
    })
  })

  it("no escribe los valores por omisión", () => {
    expect(
      escribirFiltrosDashboard({ agrupacion: "DIA", page: 1 }).toString()
    ).toBe("")
  })

  it("escribe lo elegido", () => {
    expect(
      escribirFiltrosDashboard({
        desde: "2026-10-01",
        agrupacion: "SEMANA",
        page: 3,
      }).toString()
    ).toBe("desde=2026-10-01&agrupacion=SEMANA&page=3")
  })
})

describe("periodo del dashboard", () => {
  const filtros = { agrupacion: "DIA" as const, page: 1 }

  it("sin fechas son los últimos 30 días, hoy incluido", () => {
    expect(periodoDe(filtros, HOY)).toEqual({
      desde: "2026-10-09",
      hasta: HOY,
    })
  })

  it("con solo el inicio llega hasta hoy", () => {
    expect(periodoDe({ ...filtros, desde: "2026-11-01" }, HOY)).toEqual({
      desde: "2026-11-01",
      hasta: HOY,
    })
  })

  it("con un inicio futuro no deja el periodo invertido", () => {
    expect(periodoDe({ ...filtros, desde: "2026-12-01" }, HOY)).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-01",
    })
  })

  it("con solo el fin toma los 30 días anteriores", () => {
    expect(periodoDe({ ...filtros, hasta: "2026-03-01" }, HOY)).toEqual({
      desde: "2026-01-31",
      hasta: "2026-03-01",
    })
  })
})

describe("etiqueta del periodo", () => {
  it("un día o una semana se nombran por su fecha", () => {
    expect(etiquetaPeriodo("2026-11-03", "DIA")).toMatch(/^3 nov\.?$/)
    expect(etiquetaPeriodo("2026-11-02", "SEMANA")).toMatch(/^2 nov\.?$/)
  })

  it("un mes se nombra con su año", () => {
    expect(etiquetaPeriodo("2026-11-01", "MES")).toMatch(/^nov\.? 2026$/)
  })

  it("no cambia de día por la zona del equipo", () => {
    expect(etiquetaPeriodo("2026-11-01", "DIA")).toMatch(/^1 nov\.?$/)
  })
})
