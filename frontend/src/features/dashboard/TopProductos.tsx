import type { Periodo, ProductoVendido } from "@/api/reportes"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { formatearPrecio } from "@/lib/formato"

import { Seccion } from "./Seccion"
import { useTopProductos } from "./useDashboard"

const COLUMNAS: Columna<ProductoVendido>[] = [
  {
    id: "producto",
    titulo: "Producto",
    celda: (p) => (
      <div className="flex flex-col [overflow-wrap:anywhere] whitespace-normal">
        {p.producto}
        <span className="text-xs text-muted-foreground">{p.categoria}</span>
      </div>
    ),
  },
  {
    id: "unidades",
    titulo: "Unidades",
    derecha: true,
    celda: (p) => p.unidades,
  },
  {
    id: "ventas",
    titulo: "Ventas",
    derecha: true,
    celda: (p) => formatearPrecio(p.ventas),
  },
]

const TOPE = 10

export function TopProductos({ periodo }: { periodo: Periodo }) {
  const top = useTopProductos(periodo)
  const filas = top.data ?? []

  return (
    <Seccion titulo="Productos más vendidos">
      <DataTable
        columnas={COLUMNAS}
        filas={filas}
        idFila={(p) => p.idProducto}
        page={1}
        pageSize={TOPE}
        total={filas.length}
        alCambiarPagina={() => undefined}
        cargando={top.isPending}
        error={top.isError ? top.error : undefined}
        reintentar={() => void top.refetch()}
        tituloVacio="Sin ventas en este periodo"
      />
    </Seccion>
  )
}
