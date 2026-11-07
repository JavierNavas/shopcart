import { lazy, Suspense, useState } from "react"

import type { Agrupacion, Periodo, VentaPeriodo } from "@/api/reportes"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Button } from "@/components/ui/button"
import { formatearPrecio } from "@/lib/formato"

import { etiquetaPeriodo } from "./filtrosDashboard"
import { Seccion } from "./Seccion"
import { useVentas } from "./useDashboard"

// Aparte: la tienda no debe descargar la librería de gráficas.
const GraficaVentas = lazy(() => import("./GraficaVentas"))

const columnas = (agrupacion: Agrupacion): Columna<VentaPeriodo>[] => [
  {
    id: "periodo",
    titulo: "Periodo",
    celda: (v) => etiquetaPeriodo(v.periodo, agrupacion),
  },
  { id: "pedidos", titulo: "Pedidos", derecha: true, celda: (v) => v.pedidos },
  {
    id: "devoluciones",
    titulo: "Devoluciones",
    derecha: true,
    soloEscritorio: true,
    celda: (v) => formatearPrecio(v.devoluciones),
  },
  {
    id: "ventasNetas",
    titulo: "Ventas netas",
    derecha: true,
    celda: (v) => formatearPrecio(v.ventasNetas),
  },
]

interface Props {
  periodo: Periodo
  agrupacion: Agrupacion
}

export function VentasPorPeriodo({ periodo, agrupacion }: Props) {
  const ventas = useVentas(periodo, agrupacion)
  const [enTabla, setEnTabla] = useState(false)
  const filas = ventas.data ?? []
  const hayVentas = filas.some((v) => v.pedidos > 0 || v.ventasNetas !== 0)

  return (
    <Seccion
      titulo="Ventas netas por periodo"
      accion={
        hayVentas && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEnTabla(!enTabla)}
          >
            {enTabla ? "Ver gráfica" : "Ver como tabla"}
          </Button>
        )
      }
    >
      {ventas.isError ? (
        <EstadoError
          error={ventas.error}
          reintentar={() => void ventas.refetch()}
        />
      ) : !ventas.data ? (
        <Cargando />
      ) : !hayVentas ? (
        <EstadoVacio titulo="Sin ventas en este periodo" />
      ) : enTabla ? (
        <div className="max-h-96 overflow-y-auto">
          <DataTable
            columnas={columnas(agrupacion)}
            filas={filas}
            idFila={(v) => v.periodo}
            page={1}
            pageSize={filas.length}
            total={filas.length}
            alCambiarPagina={() => undefined}
            tituloVacio="Sin ventas en este periodo"
          />
        </div>
      ) : (
        <Suspense fallback={<Cargando />}>
          <GraficaVentas ventas={filas} agrupacion={agrupacion} />
        </Suspense>
      )}
    </Seccion>
  )
}
