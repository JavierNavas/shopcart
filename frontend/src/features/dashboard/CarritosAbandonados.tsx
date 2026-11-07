import type { CarritoAbandonado, Periodo } from "@/api/reportes"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { CARRITOS_POR_PAGINA } from "./filtrosDashboard"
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

interface Props {
  periodo: Periodo
  page: number
  alCambiarPagina: (page: number) => void
}

export function CarritosAbandonados({ periodo, page, alCambiarPagina }: Props) {
  const carritos = useCarritosAbandonados(periodo, page)
  const datos = datosVigentes(carritos)

  return (
    <Seccion titulo="Carritos abandonados">
      <DataTable
        columnas={COLUMNAS}
        filas={datos?.items ?? []}
        idFila={(c) => c.idCarrito}
        page={datos?.page ?? page}
        pageSize={datos?.pageSize ?? CARRITOS_POR_PAGINA}
        total={datos?.total ?? 0}
        alCambiarPagina={alCambiarPagina}
        cargando={carritos.isFetching && !datos}
        error={datos ? undefined : carritos.error}
        reintentar={() => void carritos.refetch()}
        tituloVacio="No hay carritos abandonados"
      />
    </Seccion>
  )
}
