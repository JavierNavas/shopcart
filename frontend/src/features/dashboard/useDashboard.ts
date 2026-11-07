import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  listarCarritosAbandonados,
  listarTopProductos,
  listarVentas,
  listarVentasPorCategoria,
  obtenerResumen,
  type Agrupacion,
  type Periodo,
} from "@/api/reportes"
import { fechaDeHoy } from "@/lib/fechasFiltro"

import {
  CARRITOS_POR_PAGINA,
  escribirFiltrosDashboard,
  leerFiltrosDashboard,
  periodoDe,
  type FiltrosDashboard,
} from "./filtrosDashboard"

const CLAVE = ["reportes"]

// Sin datos de relleno: bajo las fechas nuevas parecerían ser de ese periodo.
const opciones = { networkMode: "always" } as const

export const useResumen = (periodo: Periodo) =>
  useQuery({
    ...opciones,
    queryKey: [...CLAVE, "resumen", periodo],
    queryFn: () => obtenerResumen(periodo),
  })

export const useVentas = (periodo: Periodo, agrupacion: Agrupacion) =>
  useQuery({
    ...opciones,
    queryKey: [...CLAVE, "ventas", periodo, agrupacion],
    queryFn: () => listarVentas(periodo, agrupacion),
  })

export const useVentasPorCategoria = (periodo: Periodo) =>
  useQuery({
    ...opciones,
    queryKey: [...CLAVE, "categorias", periodo],
    queryFn: () => listarVentasPorCategoria(periodo),
  })

export const useTopProductos = (periodo: Periodo) =>
  useQuery({
    ...opciones,
    queryKey: [...CLAVE, "top", periodo],
    queryFn: () => listarTopProductos(periodo),
  })

export const useCarritosAbandonados = (
  periodo: Periodo,
  page: number,
  filtros: { horas?: number; sort?: string; order?: string }
) =>
  useQuery({
    ...opciones,
    queryKey: [...CLAVE, "carritos", periodo, page, filtros],
    queryFn: () =>
      listarCarritosAbandonados(periodo, page, CARRITOS_POR_PAGINA, filtros),
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosDashboard() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosDashboard(params), [params])
  const periodo = useMemo(() => periodoDe(filtros, fechaDeHoy()), [filtros])

  return {
    filtros,
    periodo,
    cambiar: (cambios: Partial<FiltrosDashboard>) =>
      setParams(escribirFiltrosDashboard({ ...filtros, page: 1, ...cambios })),
  }
}
