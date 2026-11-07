import { describe, expect, it } from "vitest"

import type { Cupon } from "@/api/cupones"

import {
  conservarVigencia,
  cuponAFormulario,
  esquemaCupon,
  FORMULARIO_CUPON_VACIO,
} from "./esquemaCupon"

const VALIDO = {
  ...FORMULARIO_CUPON_VACIO,
  codigo: " ahorra10 ",
  valor: "10",
  vigenteDesde: "2026-01-01T00:00",
  vigenteHasta: "2026-02-01T08:30:15",
}

/** Por campo, el primer mensaje: es el que muestra el formulario. */
const errores = (datos: object) => {
  const resultado = esquemaCupon.safeParse({ ...VALIDO, ...datos })
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.toReversed().map((i) => [i.path[0], i.message])
      )
}

describe("formulario de cupón", () => {
  it("convierte al formato del API, con hora de Guatemala", () => {
    expect(esquemaCupon.parse(VALIDO)).toEqual({
      codigo: "AHORRA10",
      descripcion: null,
      tipo: "PORCENTAJE",
      valor: 10,
      vigenteDesde: "2026-01-01T00:00:00-06:00",
      vigenteHasta: "2026-02-01T08:30:15-06:00",
      montoMinimo: 0,
      limiteTotal: null,
      limitePorCliente: null,
      idCategoria: null,
      activo: true,
    })
  })

  it("convierte los límites y la categoría a número", () => {
    expect(
      esquemaCupon.parse({
        ...VALIDO,
        montoMinimo: "99.50",
        limiteTotal: "5",
        limitePorCliente: "1",
        idCategoria: "7",
      })
    ).toMatchObject({
      montoMinimo: 99.5,
      limiteTotal: 5,
      limitePorCliente: 1,
      idCategoria: 7,
    })
  })

  it("rechaza un código con espacios o acentos", () => {
    expect(errores({ codigo: "año nuevo" }).codigo).toMatch(/De 3 a 30/)
  })

  it("un porcentaje no pasa de 100, pero un monto fijo sí", () => {
    expect(errores({ valor: "100.01" }).valor).toMatch(/no puede pasar de 100/)
    expect(errores({ valor: "150", tipo: "MONTO" })).toEqual({})
  })

  it("el valor debe ser mayor que cero y con dos decimales", () => {
    expect(errores({ valor: "0" }).valor).toBeTruthy()
    expect(errores({ valor: "1.999" }).valor).toBe("Escribe un monto")
  })

  it("los límites son enteros positivos hasta un millón", () => {
    expect(errores({ limiteTotal: "0" }).limiteTotal).toBeTruthy()
    expect(errores({ limiteTotal: "1.5" }).limiteTotal).toBeTruthy()
    expect(
      errores({ limitePorCliente: "1000001" }).limitePorCliente
    ).toBeTruthy()
  })

  it("exige que el fin sea posterior al inicio", () => {
    const fin = { vigenteHasta: "2026-01-01T00:00:00" }
    expect(errores(fin).vigenteHasta).toMatch(/posterior/)
  })

  it("rechaza un año que con la zona horaria se saldría del calendario", () => {
    expect(errores({ vigenteHasta: "9999-12-31T23:00" }).vigenteHasta).toBe(
      "Escribe una fecha válida"
    )
    expect(errores({ vigenteHasta: "9998-12-31T23:00" })).toEqual({})
  })

  it("rechaza el año a medio escribir y una fecha vacía", () => {
    expect(errores({ vigenteDesde: "0002-01-01T00:00" }).vigenteDesde).toBe(
      "Escribe una fecha válida"
    )
    expect(errores({ vigenteHasta: "" }).vigenteHasta).toBe(
      "Escribe una fecha válida"
    )
  })
})

describe("cupón a formulario", () => {
  const cupon: Cupon = {
    idCupon: 4,
    versionEdicion: 1,
    codigo: "AHORRA10",
    descripcion: null,
    tipo: "MONTO",
    valor: 25.5,
    vigenteDesde: "2026-01-01T06:00:00.000Z",
    vigenteHasta: "2026-01-01T05:59:59.000Z",
    montoMinimo: 0,
    limiteTotal: null,
    limitePorCliente: 2,
    usosActuales: 0,
    idCategoria: 7,
    nombreCategoria: "Audio",
    activo: false,
    estado: "INACTIVO",
    creadoEn: "2026-01-01T00:00:00.000Z",
  }

  it("muestra la hora de Guatemala y deja vacío lo que no tiene valor", () => {
    expect(cuponAFormulario(cupon)).toEqual({
      codigo: "AHORRA10",
      descripcion: "",
      tipo: "MONTO",
      valor: "25.50",
      vigenteDesde: "2026-01-01T00:00:00",
      // Cae en el día anterior: la conversión no puede dejar el día de UTC.
      vigenteHasta: "2025-12-31T23:59:59",
      montoMinimo: "0.00",
      limiteTotal: "",
      limitePorCliente: "2",
      idCategoria: "7",
      activo: false,
    })
  })

  it("conserva los milisegundos de una fecha que nadie tocó", () => {
    const original = {
      ...cupon,
      vigenteDesde: "2026-11-14T14:32:52.775Z",
      vigenteHasta: "2027-11-07T14:32:52.775Z",
    }
    const datos = esquemaCupon.parse({
      ...cuponAFormulario(original),
      vigenteHasta: "2027-12-01T00:00",
    })

    expect(conservarVigencia(datos, original)).toMatchObject({
      vigenteDesde: "2026-11-14T14:32:52.775Z",
      vigenteHasta: "2027-12-01T00:00:00-06:00",
    })
  })

  it("ida y vuelta no cambia las fechas", () => {
    const { vigenteDesde } = esquemaCupon.parse({
      ...cuponAFormulario(cupon),
      vigenteHasta: "2027-01-01T00:00",
    })
    expect(new Date(vigenteDesde).toISOString()).toBe(cupon.vigenteDesde)
  })
})
