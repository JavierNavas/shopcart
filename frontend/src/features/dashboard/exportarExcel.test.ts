import { describe, expect, it } from "vitest"

import type {
  ProductoVendido,
  Resumen,
  VentaCategoria,
  VentaPeriodo,
} from "@/api/reportes"

import { armarHojas, nombreDelArchivo } from "./exportarExcel"

const resumen: Resumen = {
  desde: "2026-10-01",
  hasta: "2026-10-31",
  pedidos: 12,
  ventasBrutas: 1500.5,
  devoluciones: 100.25,
  ventasNetas: 1400.25,
  ticketPromedio: 116.69,
  unidadesVendidas: 30,
  pedidosCancelados: 2,
  carritosAbandonados: 4,
}

const ventas: VentaPeriodo[] = [
  {
    periodo: "2026-10-01",
    pedidos: 3,
    ventasBrutas: 300,
    devoluciones: 0,
    ventasNetas: 300,
    ticketPromedio: 100,
  },
]

const categorias: VentaCategoria[] = [
  {
    idCategoria: 1,
    categoria: "Ropa",
    pedidos: 5,
    unidades: 9,
    ventas: 770.1,
    porcentaje: 55.01,
  },
]

const top: ProductoVendido[] = [
  {
    idProducto: 7,
    producto: "Pantalón",
    categoria: "Ropa",
    pedidos: 4,
    unidades: 6,
    ventas: 450,
  },
]

const hojas = () =>
  armarHojas({ resumen, ventas, categorias, top, agrupacion: "SEMANA" })

const valor = (celda: unknown) =>
  celda !== null && typeof celda === "object" && "value" in celda
    ? celda.value
    : celda

const fila = (hoja: number, indice: number) =>
  hojas()[hoja].data[indice].map(valor)

describe("exportar el panel a Excel", () => {
  it("arma una hoja por sección del panel", () => {
    expect(hojas().map((hoja) => hoja.sheet)).toEqual([
      "Resumen",
      "Ventas por periodo",
      "Por categoría",
      "Top productos",
    ])
  })

  it("el resumen dice el periodo, la agrupación y los indicadores", () => {
    const filas = hojas()[0].data.map((celdas) => celdas.map(valor))

    expect(filas).toContainEqual(["Desde", "2026-10-01"])
    expect(filas).toContainEqual(["Hasta", "2026-10-31"])
    expect(filas).toContainEqual(["Ventas agrupadas por", "Semana"])
    expect(filas).toContainEqual(["Ventas netas (Q)", 1400.25])
    expect(filas).toContainEqual(["Carritos abandonados", 4])
  })

  it("los montos son números con formato de dinero, sin recalcular", () => {
    const celda = hojas()[1].data[1][2]

    expect(celda).toMatchObject({ value: 300, format: "#,##0.00" })
    expect(fila(1, 1)).toEqual(["2026-10-01", 3, 300, 0, 300, 100])
  })

  it("el porcentaje por categoría queda como porcentaje de Excel", () => {
    expect(hojas()[2].data[1][4]).toMatchObject({
      value: 0.5501,
      format: "0.00%",
    })
  })

  it("cada tabla empieza con su encabezado", () => {
    expect(fila(3, 0)).toEqual([
      "Producto",
      "Categoría",
      "Pedidos",
      "Unidades",
      "Ventas (Q)",
    ])
    expect(fila(3, 1)).toEqual(["Pantalón", "Ropa", 4, 6, 450])
  })

  it("una sección sin datos deja solo el encabezado", () => {
    const vacias = armarHojas({
      resumen,
      ventas: [],
      categorias: [],
      top: [],
      agrupacion: "DIA",
    })

    expect(vacias[1].data).toHaveLength(1)
  })

  it("el nombre del archivo lleva el periodo", () => {
    expect(nombreDelArchivo(resumen)).toBe(
      "reporte-ventas-2026-10-01-a-2026-10-31.xlsx"
    )
  })
})
