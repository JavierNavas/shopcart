import type { CarritoAbandonado, Periodo } from "@/api/reportes"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { FiltroOpciones } from "@/components/comunes/FiltroOpciones"
import { formatearFecha, formatearPrecio } from "@/lib/formato"
import type { Direccion } from "@/lib/ordenUrl"

import { ContenidoReporte } from "./ContenidoReporte"
import { HORAS_DE_ABANDONO, type OrdenCarritos } from "./filtrosDashboard"
import { Seccion } from "./Seccion"
import { useCarritosAbandonados } from "./useDashboard"

const COLUMNAS: Columna<CarritoAbandonado>[] = [
  {
    id: "cliente",
    titulo: "Cliente",
    celda: ({
      cliente,
      ultimaActividadEn,
      cantidadArticulos,
      horasSinActividad,
    }) => (
      <div className="flex flex-col [overflow-wrap:anywhere] whitespace-normal">
        {cliente?.nombre ?? "Invitado"}
        {cliente && (
          <span className="text-xs text-muted-foreground">
            {cliente.correo}
          </span>
        )}
        <span className="text-xs text-muted-foreground sm:hidden">
          {formatearFecha(ultimaActividadEn)}
        </span>
        <span className="text-xs text-muted-foreground xl:hidden">
          {cantidadArticulos}{" "}
          {cantidadArticulos === 1 ? "artículo" : "artículos"} ·{" "}
          {horasSinActividad} h sin actividad
        </span>
      </div>
    ),
  },
  {
    id: "ultimaActividadEn",
    titulo: "Última actividad",
    ordenable: true,
    soloEscritorio: true,
    celda: (c) => formatearFecha(c.ultimaActividadEn),
  },
  {
    id: "horas",
    titulo: "Sin actividad",
    derecha: true,
    soloPantallaAncha: true,
    celda: (c) => `${c.horasSinActividad} h`,
  },
  {
    id: "cantidadArticulos",
    titulo: "Artículos",
    ordenable: true,
    derecha: true,
    soloPantallaAncha: true,
    celda: (c) => c.cantidadArticulos,
  },
  {
    id: "subtotal",
    titulo: "Subtotal",
    ordenable: true,
    derecha: true,
    celda: (c) => formatearPrecio(c.subtotal),
  },
]

const OPCIONES_HORAS = HORAS_DE_ABANDONO.map((horas) => ({
  value: String(horas),
  label: `Más de ${horas} h`,
}))

interface Props {
  periodo: Periodo
  page: number
  horas?: number
  sort?: OrdenCarritos
  order?: Direccion
  alCambiarHoras: (horas: number | undefined) => void
  alOrdenar: (sort: OrdenCarritos, order: Direccion) => void
  alCambiarPagina: (page: number) => void
}

export function CarritosAbandonados({
  periodo,
  page,
  horas,
  sort,
  order,
  alCambiarHoras,
  alOrdenar,
  alCambiarPagina,
}: Props) {
  const carritos = useCarritosAbandonados(periodo, page, {
    horas,
    sort,
    order,
  })

  return (
    <Seccion
      titulo="Carritos abandonados"
      accion={
        <FiltroOpciones
          etiqueta="Horas sin actividad"
          todos="Umbral del sistema"
          opciones={OPCIONES_HORAS}
          valor={horas === undefined ? undefined : String(horas)}
          alCambiar={(valor) =>
            alCambiarHoras(valor === undefined ? undefined : Number(valor))
          }
        />
      }
    >
      <ContenidoReporte consulta={carritos}>
        {(datos) => (
          <DataTable
            columnas={COLUMNAS}
            filas={datos.items}
            idFila={(c) => c.idCarrito}
            page={datos.page}
            pageSize={datos.pageSize}
            total={datos.total}
            orden={{
              columna: sort ?? "ultimaActividadEn",
              direccion: order ?? "desc",
            }}
            alOrdenar={(columna, direccion) =>
              alOrdenar(columna as OrdenCarritos, direccion)
            }
            alCambiarPagina={alCambiarPagina}
            tituloVacio="No hay carritos abandonados"
          />
        )}
      </ContenidoReporte>
    </Seccion>
  )
}
