import type { CarritoAbandonado, Periodo } from "@/api/reportes"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { FiltroOpciones } from "@/components/comunes/FiltroOpciones"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { ContenidoReporte } from "./ContenidoReporte"
import { HORAS_DE_ABANDONO } from "./filtrosDashboard"
import { Seccion } from "./Seccion"
import { useCarritosAbandonados } from "./useDashboard"

const COLUMNAS: Columna<CarritoAbandonado>[] = [
  {
    id: "cliente",
    titulo: "Cliente",
    celda: ({ cliente }) => (
      <div className="flex flex-col [overflow-wrap:anywhere] whitespace-normal">
        {cliente?.nombre ?? "Invitado"}
        {cliente && (
          <span className="text-xs text-muted-foreground">
            {cliente.correo}
          </span>
        )}
      </div>
    ),
  },
  {
    id: "actividad",
    titulo: "Última actividad",
    soloEscritorio: true,
    celda: (c) => formatearFecha(c.ultimaActividadEn),
  },
  {
    id: "horas",
    titulo: "Sin actividad",
    derecha: true,
    soloEscritorio: true,
    celda: (c) => `${c.horasSinActividad} h`,
  },
  {
    id: "articulos",
    titulo: "Artículos",
    derecha: true,
    soloEscritorio: true,
    celda: (c) => c.cantidadArticulos,
  },
  {
    id: "subtotal",
    titulo: "Subtotal",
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
  alCambiarHoras: (horas: number | undefined) => void
  alCambiarPagina: (page: number) => void
}

export function CarritosAbandonados({
  periodo,
  page,
  horas,
  alCambiarHoras,
  alCambiarPagina,
}: Props) {
  const carritos = useCarritosAbandonados(periodo, page, horas)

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
            alCambiarPagina={alCambiarPagina}
            tituloVacio="No hay carritos abandonados"
          />
        )}
      </ContenidoReporte>
    </Seccion>
  )
}
