import { describe, expect, it } from "vitest"

import {
  etiquetaPeriodo,
  escribirFiltrosDashboard,
  leerFiltrosDashboard,
  periodoDe,
  problemaDelPeriodo,
  tituloPeriodo,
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

  it("conserva un fin anterior al inicio para poder avisarlo", () => {
    expect(leer("desde=2026-11-10&hasta=2026-11-01")).toMatchObject({
      desde: "2026-11-10",
      hasta: "2026-11-01",
    })
  })

  it("ignora un año a medio escribir", () => {
    expect(leer("desde=0001-01-05&hasta=0002-01-05")).toEqual({
      agrupacion: "DIA",
      page: 1,
    })
  })

  it("lee solo las horas ofrecidas", () => {
    expect(leer("horas=72").horas).toBe(72)
    expect(leer("horas=5").horas).toBeUndefined()
    expect(leer("horas=abc").horas).toBeUndefined()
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

describe("problema del periodo", () => {
  it("un periodo válido no tiene problema", () => {
    expect(
      problemaDelPeriodo({ desde: "2026-01-01", hasta: "2026-01-01" })
    ).toBeUndefined()
  })

  it("avisa si el inicio es posterior al fin", () => {
    expect(
      problemaDelPeriodo({ desde: "2026-11-10", hasta: "2026-11-01" })
    ).toMatch(/posterior/)
  })

  it("acepta hasta el límite de 3660 días del API y avisa después", () => {
    expect(
      problemaDelPeriodo({ desde: "2016-01-01", hasta: "2026-01-08" })
    ).toBeUndefined()
    expect(
      problemaDelPeriodo({ desde: "2016-01-01", hasta: "2026-01-09" })
    ).toMatch(/10 años/)
  })
})

describe("etiqueta del periodo", () => {
  const RANGO = { desde: "2026-10-01", hasta: "2026-11-30" }

  it("un día o una semana se nombran por su fecha", () => {
    expect(etiquetaPeriodo("2026-11-03", "DIA", RANGO)).toMatch(/^3 nov\.?$/)
    expect(etiquetaPeriodo("2026-11-02", "SEMANA", RANGO)).toMatch(/^2 nov\.?$/)
  })

  it("un mes se nombra con su año", () => {
    expect(etiquetaPeriodo("2026-11-01", "MES", RANGO)).toMatch(/^nov\.? 2026$/)
  })

  it("no cambia de día por la zona del equipo", () => {
    expect(etiquetaPeriodo("2026-11-01", "DIA", RANGO)).toMatch(/^1 nov\.?$/)
  })

  it("lleva año si el rango cruza de año", () => {
    const rango = { desde: "2025-12-01", hasta: "2026-01-31" }
    expect(etiquetaPeriodo("2025-12-29", "DIA", rango)).toMatch(
      /^29 dic\.? 2025$/
    )
  })

  it("una semana cortada por el rango empieza dentro de él", () => {
    const rango = { desde: "2026-10-09", hasta: "2026-11-07" }
    expect(etiquetaPeriodo("2026-10-05", "SEMANA", rango)).toMatch(/^9 oct\.?$/)
  })

  it("el título aclara que es una semana", () => {
    expect(tituloPeriodo("2026-11-02", "SEMANA", RANGO)).toMatch(
      /^Semana del 2 nov\.?$/
    )
    expect(tituloPeriodo("2026-11-02", "DIA", RANGO)).toMatch(/^2 nov\.?$/)
  })
})
