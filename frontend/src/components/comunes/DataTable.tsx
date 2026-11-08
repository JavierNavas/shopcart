import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import type { ReactNode } from "react"

import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { SelectorOrden } from "@/components/comunes/SelectorOrden"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { Direccion } from "@/lib/ordenUrl"
import { cn } from "@/lib/utils"

export interface Columna<T> {
  id: string
  titulo: string
  ordenable?: boolean
  derecha?: boolean
  /** Se oculta en un teléfono: lo que importe de ella debe verse en otra columna. */
  soloEscritorio?: boolean
  /** Como `soloEscritorio`, para tablas anchas que además comparten pantalla con el menú lateral. */
  soloPantallaAncha?: boolean
  celda: (fila: T) => ReactNode
}

interface Props<T> {
  columnas: Columna<T>[]
  filas: T[]
  idFila: (fila: T) => string | number
  page: number
  pageSize: number
  total: number
  orden?: { columna: string; direccion: Direccion }
  /** Sin él no hay paginación: la lista ya viene completa. */
  alCambiarPagina?: (pagina: number) => void
  alOrdenar?: (columna: string, direccion: Direccion) => void
  cargando?: boolean
  error?: unknown
  reintentar?: () => void
  tituloVacio: string
  descripcionVacio?: string
}

// Solo muestra lo que el servidor devuelve: paginar y ordenar siempre es pedirle otra consulta.
export function DataTable<T>({
  columnas,
  filas,
  idFila,
  page,
  pageSize,
  total,
  orden,
  alCambiarPagina,
  alOrdenar,
  cargando,
  error,
  reintentar,
  tituloVacio,
  descripcionVacio,
}: Props<T>) {
  if (error) return <EstadoError error={error} reintentar={reintentar} />
  if (cargando && filas.length === 0) return <Cargando />
  if (filas.length === 0 && total > 0) {
    return (
      <EstadoVacio
        titulo="Esta página ya no tiene resultados"
        accion={
          <Button variant="outline" onClick={() => alCambiarPagina?.(1)}>
            Ir a la primera página
          </Button>
        }
      />
    )
  }
  if (filas.length === 0) {
    return <EstadoVacio titulo={tituloVacio} descripcion={descripcionVacio} />
  }

  const direccionDe = (id: string) =>
    orden?.columna === id ? orden.direccion : undefined
  const siguienteDireccion = (id: string): Direccion =>
    direccionDe(id) === "asc" ? "desc" : "asc"
  const desde = (page - 1) * pageSize + 1
  const hasta = Math.min(page * pageSize, total)
  const IconoOrden = (id: string) => {
    const direccion = direccionDe(id)
    if (direccion === "asc") return <ArrowUp />
    if (direccion === "desc") return <ArrowDown />
    return <ChevronsUpDown />
  }

  const ordenables = columnas.filter((columna) => columna.ordenable)
  const ocultaHasta = ordenables.some((c) => c.soloPantallaAncha)
    ? "xl:hidden"
    : ordenables.some((c) => c.soloEscritorio)
      ? "sm:hidden"
      : undefined

  return (
    <div>
      {alOrdenar && ocultaHasta && (
        <SelectorOrden
          columnas={ordenables}
          orden={orden}
          alOrdenar={alOrdenar}
          className={cn("pb-3", ocultaHasta)}
        />
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {columnas.map((columna) => (
              <TableHead
                key={columna.id}
                className={cn(
                  columna.derecha && "text-right",
                  columna.soloEscritorio && "hidden sm:table-cell",
                  columna.soloPantallaAncha && "hidden xl:table-cell"
                )}
                aria-sort={
                  direccionDe(columna.id) === "asc"
                    ? "ascending"
                    : direccionDe(columna.id) === "desc"
                      ? "descending"
                      : undefined
                }
              >
                {columna.ordenable ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Ordenar por ${columna.titulo}`}
                    onClick={() =>
                      alOrdenar?.(columna.id, siguienteDireccion(columna.id))
                    }
                  >
                    {columna.titulo}
                    {IconoOrden(columna.id)}
                  </Button>
                ) : (
                  columna.titulo
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filas.map((fila) => (
            <TableRow key={idFila(fila)}>
              {columnas.map((columna) => (
                <TableCell
                  key={columna.id}
                  className={cn(
                    columna.derecha && "text-right tabular-nums",
                    columna.soloEscritorio && "hidden sm:table-cell",
                    columna.soloPantallaAncha && "hidden xl:table-cell"
                  )}
                >
                  {columna.celda(fila)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {alCambiarPagina && (
        <div className="flex items-center justify-between gap-3 pt-3 text-sm text-muted-foreground">
          <span>{`${desde} a ${hasta} de ${total}`}</span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              aria-label="Página anterior"
              onClick={() => alCambiarPagina(page - 1)}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={hasta >= total}
              aria-label="Página siguiente"
              onClick={() => alCambiarPagina(page + 1)}
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
