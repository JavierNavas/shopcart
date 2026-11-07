import type { Periodo } from "@/api/reportes"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { formatearPrecio } from "@/lib/formato"

import { Seccion } from "./Seccion"
import { useVentasPorCategoria } from "./useDashboard"

export function VentasPorCategoria({ periodo }: { periodo: Periodo }) {
  const categorias = useVentasPorCategoria(periodo)
  const filas = categorias.data ?? []
  const mayor = Math.max(...filas.map(({ ventas }) => ventas), 0)

  return (
    <Seccion titulo="Ventas por categoría">
      {categorias.isError ? (
        <EstadoError
          error={categorias.error}
          reintentar={() => void categorias.refetch()}
        />
      ) : !categorias.data ? (
        <Cargando />
      ) : filas.length === 0 ? (
        <EstadoVacio titulo="Sin ventas en este periodo" />
      ) : (
        <ul className="flex flex-col gap-3">
          {filas.map(({ idCategoria, categoria, ventas, porcentaje }) => (
            <li key={idCategoria} className="flex flex-col gap-1 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="font-medium [overflow-wrap:anywhere]">
                  {categoria}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {formatearPrecio(ventas)} · {porcentaje} %
                </span>
              </div>
              {/* Escala contra la mayor, no contra el total: compara categorías entre sí. */}
              <div
                className="h-3 rounded-r bg-chart-1"
                style={{ width: `${mayor > 0 ? (ventas / mayor) * 100 : 0}%` }}
              />
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  )
}
