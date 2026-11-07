import type { Periodo, ProductoVendido } from "@/api/reportes"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { formatearPrecio } from "@/lib/formato"

import { ContenidoReporte } from "./ContenidoReporte"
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

export function TopProductos({ periodo }: { periodo: Periodo }) {
  const top = useTopProductos(periodo)

  return (
    <Seccion titulo="Productos más vendidos">
      <ContenidoReporte consulta={top}>
        {(filas) => (
          <DataTable
            columnas={COLUMNAS}
            filas={filas}
            idFila={(p) => p.idProducto}
            page={1}
            pageSize={filas.length}
            total={filas.length}
            tituloVacio="Sin ventas en este periodo"
          />
        )}
      </ContenidoReporte>
    </Seccion>
  )
}
