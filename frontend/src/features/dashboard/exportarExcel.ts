import type { Cell, SheetData } from "write-excel-file/browser"

import type {
  Agrupacion,
  Periodo,
  ProductoVendido,
  Resumen,
  VentaCategoria,
  VentaPeriodo,
} from "@/api/reportes"

export interface DatosExportacion {
  resumen: Resumen
  ventas: VentaPeriodo[]
  categorias: VentaCategoria[]
  top: ProductoVendido[]
  agrupacion: Agrupacion
}

export interface Hoja {
  sheet: string
  data: SheetData
  columns: { width: number }[]
}

const AGRUPACIONES: Record<Agrupacion, string> = {
  DIA: "Día",
  SEMANA: "Semana",
  MES: "Mes",
}

// Los montos van como números con formato: en Excel se pueden sumar y graficar.
const dinero = (value: number): Cell => ({ value, format: "#,##0.00" })
const encabezado = (titulos: string[]): Cell[] =>
  titulos.map((value) => ({ value, fontWeight: "bold" }))
const anchos = (...columnas: number[]) => columnas.map((width) => ({ width }))

function hojaResumen(r: Resumen, agrupacion: Agrupacion): Hoja {
  return {
    sheet: "Resumen",
    columns: anchos(26, 16),
    data: [
      encabezado(["Indicador", "Valor"]),
      ["Desde", r.desde],
      ["Hasta", r.hasta],
      ["Ventas agrupadas por", AGRUPACIONES[agrupacion]],
      ["Ventas netas (Q)", dinero(r.ventasNetas)],
      ["Ventas brutas (Q)", dinero(r.ventasBrutas)],
      ["Devoluciones (Q)", dinero(r.devoluciones)],
      ["Ticket promedio (Q)", dinero(r.ticketPromedio)],
      ["Pedidos", r.pedidos],
      ["Unidades vendidas", r.unidadesVendidas],
      ["Pedidos cancelados", r.pedidosCancelados],
      ["Carritos abandonados", r.carritosAbandonados],
    ],
  }
}

/** Lo mismo que muestra el panel, sin recalcular nada: los montos vienen de la base. */
export function armarHojas(datos: DatosExportacion): Hoja[] {
  return [
    hojaResumen(datos.resumen, datos.agrupacion),
    {
      sheet: "Ventas por periodo",
      columns: anchos(18, 10, 16, 16, 16, 16),
      data: [
        encabezado([
          "Inicio del periodo",
          "Pedidos",
          "Ventas brutas (Q)",
          "Devoluciones (Q)",
          "Ventas netas (Q)",
          "Ticket promedio (Q)",
        ]),
        ...datos.ventas.map((v) => [
          v.periodo,
          v.pedidos,
          dinero(v.ventasBrutas),
          dinero(v.devoluciones),
          dinero(v.ventasNetas),
          dinero(v.ticketPromedio),
        ]),
      ],
    },
    {
      sheet: "Por categoría",
      columns: anchos(22, 10, 10, 16, 12),
      data: [
        encabezado([
          "Categoría",
          "Pedidos",
          "Unidades",
          "Ventas (Q)",
          "% del total",
        ]),
        ...datos.categorias.map((c) => [
          c.categoria,
          c.pedidos,
          c.unidades,
          dinero(c.ventas),
          // El API da 55.01; Excel guarda el porcentaje como 0.5501.
          { value: c.porcentaje / 100, format: "0.00%" },
        ]),
      ],
    },
    {
      sheet: "Top productos",
      columns: anchos(34, 18, 10, 10, 16),
      data: [
        encabezado([
          "Producto",
          "Categoría",
          "Pedidos",
          "Unidades",
          "Ventas (Q)",
        ]),
        ...datos.top.map((p) => [
          p.producto,
          p.categoria,
          p.pedidos,
          p.unidades,
          dinero(p.ventas),
        ]),
      ],
    },
  ]
}

export const nombreDelArchivo = ({ desde, hasta }: Periodo) =>
  `reporte-ventas-${desde}-a-${hasta}.xlsx`

/** La librería se descarga solo al exportar: quien abre el panel no la paga. */
export async function descargarExcel(
  datos: DatosExportacion,
  periodo: Periodo
) {
  const { default: escribirExcel } = await import("write-excel-file/browser")
  // El nombre lleva el periodo elegido en pantalla.
  await escribirExcel(armarHojas(datos)).toFile(nombreDelArchivo(periodo))
}
