import {
  hashKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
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

import { descargarExcel } from "./exportarExcel"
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

// Las mismas consultas sirven a la pantalla y a la exportación: lo ya cargado sale de la caché.
const consultaResumen = (periodo: Periodo) => ({
  ...opciones,
  queryKey: [...CLAVE, "resumen", periodo],
  queryFn: () => obtenerResumen(periodo),
})

const consultaVentas = (periodo: Periodo, agrupacion: Agrupacion) => ({
  ...opciones,
  queryKey: [...CLAVE, "ventas", periodo, agrupacion],
  queryFn: () => listarVentas(periodo, agrupacion),
})

const consultaCategorias = (periodo: Periodo) => ({
  ...opciones,
  queryKey: [...CLAVE, "categorias", periodo],
  queryFn: () => listarVentasPorCategoria(periodo),
})

const consultaTop = (periodo: Periodo) => ({
  ...opciones,
  queryKey: [...CLAVE, "top", periodo],
  queryFn: () => listarTopProductos(periodo),
})

export const useResumen = (periodo: Periodo) =>
  useQuery(consultaResumen(periodo))

export const useVentas = (periodo: Periodo, agrupacion: Agrupacion) =>
  useQuery(consultaVentas(periodo, agrupacion))

export const useVentasPorCategoria = (periodo: Periodo) =>
  useQuery(consultaCategorias(periodo))

export const useTopProductos = (periodo: Periodo) =>
  useQuery(consultaTop(periodo))

/** Descarga el panel en Excel con el mismo periodo y agrupación que se ven en pantalla. */
export function useExportarExcel(periodo: Periodo, agrupacion: Agrupacion) {
  const consultas = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const [resumen, ventas, categorias, top] = await Promise.all([
        consultas.fetchQuery(consultaResumen(periodo)),
        consultas.fetchQuery(consultaVentas(periodo, agrupacion)),
        consultas.fetchQuery(consultaCategorias(periodo)),
        consultas.fetchQuery(consultaTop(periodo)),
      ])
      await descargarExcel(
        { resumen, ventas, categorias, top, agrupacion },
        periodo
      )
    },
  })
}

export const useCarritosAbandonados = (
  periodo: Periodo,
  page: number,
  { horas, sort, order }: { horas?: number; sort?: string; order?: string }
) => {
  const conjunto = { periodo, horas }
  return useQuery({
    ...opciones,
    queryKey: [...CLAVE, "carritos", conjunto, page, sort, order],
    queryFn: () =>
      listarCarritosAbandonados(periodo, page, CARRITOS_POR_PAGINA, {
        horas,
        sort,
        order,
      }),
    // Ordenar o paginar recorre los mismos carritos: la tabla sigue en pantalla mientras llegan.
    placeholderData: (anteriores, consulta) =>
      consulta && hashKey([consulta.queryKey[2]]) === hashKey([conjunto])
        ? anteriores
        : undefined,
  })
}

/** Una pestaña abierta pasada la medianoche debe seguir mostrando los últimos días. */
function useDiaActual() {
  const [hoy, setHoy] = useState(fechaDeHoy)

  useEffect(() => {
    const revision = setInterval(() => setHoy(fechaDeHoy()), 60_000)
    return () => clearInterval(revision)
  }, [])

  return hoy
}

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosDashboard() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosDashboard(params), [params])
  const hoy = useDiaActual()
  const periodo = useMemo(() => periodoDe(filtros, hoy), [filtros, hoy])

  return {
    filtros,
    periodo,
    cambiar: (cambios: Partial<FiltrosDashboard>) =>
      setParams(escribirFiltrosDashboard({ ...filtros, page: 1, ...cambios })),
  }
}
