import { AGRUPACIONES, type Agrupacion } from "@/api/reportes"
import { CampoFecha } from "@/components/comunes/CampoFecha"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { CarritosAbandonados } from "./CarritosAbandonados"
import { problemaDelPeriodo } from "./filtrosDashboard"
import { TarjetasResumen } from "./TarjetasResumen"
import { TopProductos } from "./TopProductos"
import { useFiltrosDashboard } from "./useDashboard"
import { VentasPorCategoria } from "./VentasPorCategoria"
import { VentasPorPeriodo } from "./VentasPorPeriodo"

const ETIQUETAS: Record<Agrupacion, string> = {
  DIA: "Día",
  SEMANA: "Semana",
  MES: "Mes",
}

export function Dashboard() {
  const { filtros, periodo, cambiar } = useFiltrosDashboard()
  const problema = problemaDelPeriodo(periodo)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-3xl font-bold">Panel</h1>

      <div className="flex flex-wrap items-end gap-3">
        <CampoFecha
          etiqueta="Desde"
          valor={periodo.desde}
          maximo={periodo.hasta}
          alCambiar={(desde) => cambiar({ desde })}
        />
        <CampoFecha
          etiqueta="Hasta"
          valor={periodo.hasta}
          minimo={periodo.desde}
          alCambiar={(hasta) => cambiar({ hasta })}
        />
        <ToggleGroup
          aria-label="Agrupar ventas por"
          variant="outline"
          value={[filtros.agrupacion]}
          onValueChange={([agrupacion]) => {
            // Tocar la opción ya elegida no debe dejarla sin agrupación.
            if (agrupacion) {
              // Solo cambia la gráfica: los carritos siguen en su página.
              cambiar({
                agrupacion: agrupacion as Agrupacion,
                page: filtros.page,
              })
            }
          }}
        >
          {AGRUPACIONES.map((agrupacion) => (
            <ToggleGroupItem key={agrupacion} value={agrupacion}>
              {ETIQUETAS[agrupacion]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {problema ? (
        <Alert variant="destructive">
          <AlertDescription>{problema}</AlertDescription>
        </Alert>
      ) : (
        <>
          <TarjetasResumen periodo={periodo} />
          <VentasPorPeriodo periodo={periodo} agrupacion={filtros.agrupacion} />
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <VentasPorCategoria periodo={periodo} />
            <TopProductos periodo={periodo} />
          </div>
          <CarritosAbandonados
            periodo={periodo}
            page={filtros.page}
            horas={filtros.horas}
            sort={filtros.sort}
            order={filtros.order}
            alCambiarHoras={(horas) => cambiar({ horas })}
            alOrdenar={(sort, order) => cambiar({ sort, order })}
            alCambiarPagina={(page) => cambiar({ page })}
          />
        </>
      )}
    </div>
  )
}
