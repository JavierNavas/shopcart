import { describe, expect, it, vi } from "vitest"

import {
  contarArticulos,
  contarProductos,
  formatearDia,
  formatearFecha,
  formatearPrecio,
  formatearTiempo,
} from "./formato"

describe("formatearTiempo", () => {
  it("muestra minutos y segundos con dos dígitos", () => {
    expect(formatearTiempo(900)).toBe("15:00")
    expect(formatearTiempo(65)).toBe("01:05")
    expect(formatearTiempo(0)).toBe("00:00")
  })
})

describe("contarArticulos", () => {
  it("concuerda con la cantidad", () => {
    expect(contarArticulos(1)).toBe("1 artículo")
    expect(contarArticulos(3)).toBe("3 artículos")
  })
})

describe("contarProductos", () => {
  it.each([
    [0, "0 productos"],
    [1, "1 producto"],
    [18, "18 productos"],
  ])("%d se muestra como %s", (cantidad, texto) => {
    expect(contarProductos(cantidad)).toBe(texto)
  })
})

describe("formatearPrecio", () => {
  it.each([
    [149.9, "Q149.90"],
    [0, "Q0.00"],
    [1299.9, "Q1,299.90"],
    [1000000, "Q1,000,000.00"],
  ])("%d se muestra como %s", (monto, texto) => {
    expect(formatearPrecio(monto)).toBe(texto)
  })
})

describe("formatearDia", () => {
  it("usa el día de Guatemala, aunque en UTC ya sea el siguiente", () => {
    expect(formatearDia("2026-01-01T05:59:59.000Z")).toMatch(/^31 dic\.? 2025$/)
  })
})

describe("formatearFecha", () => {
  it("muestra la hora de Guatemala, sea cual sea la del equipo", () => {
    expect(formatearFecha("2026-10-29T18:27:00.000Z")).toMatch(
      /^29 oct\.? 2026, 12:27$/
    )
  })

  it("una fecha sin zona viene en UTC: la vista del historial no la trae", () => {
    // Con el equipo en UTC, leerla como hora local daría lo mismo y la prueba no detectaría nada.
    vi.stubEnv("TZ", "America/Guatemala")
    expect(formatearFecha("2026-10-29T18:27:00")).toMatch(
      /^29 oct\.? 2026, 12:27$/
    )
    vi.unstubAllEnvs()
  })

  it("el cambio de día también se calcula en Guatemala", () => {
    expect(formatearFecha("2026-11-01T02:05:00Z")).toMatch(
      /^31 oct\.? 2026, 20:05$/
    )
  })
})
