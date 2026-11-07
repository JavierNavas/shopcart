import type { Periodo, Resumen } from "@/api/reportes"
import { EstadoError } from "@/components/comunes/EstadoError"
import { Skeleton } from "@/components/ui/skeleton"
import { formatearPrecio } from "@/lib/formato"

import { useResumen } from "./useDashboard"

const miles = new Intl.NumberFormat("en-US")
const cantidad = (valor: number) => miles.format(valor)

const INDICADORES: {
  titulo: string
  valor: (resumen: Resumen) => string
}[] = [
  { titulo: "Ventas netas", valor: (r) => formatearPrecio(r.ventasNetas) },
  { titulo: "Pedidos", valor: (r) => cantidad(r.pedidos) },
  {
    titulo: "Ticket promedio",
    valor: (r) => formatearPrecio(r.ticketPromedio),
  },
  { titulo: "Unidades vendidas", valor: (r) => cantidad(r.unidadesVendidas) },
  { titulo: "Ventas brutas", valor: (r) => formatearPrecio(r.ventasBrutas) },
  { titulo: "Devoluciones", valor: (r) => formatearPrecio(r.devoluciones) },
  {
    titulo: "Pedidos cancelados",
    valor: (r) => cantidad(r.pedidosCancelados),
  },
  {
    titulo: "Carritos abandonados",
    valor: (r) => cantidad(r.carritosAbandonados),
  },
]

export function TarjetasResumen({ periodo }: { periodo: Periodo }) {
  const resumen = useResumen(periodo)

  if (resumen.isError) {
    return (
      <EstadoError
        error={resumen.error}
        reintentar={() => void resumen.refetch()}
      />
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {INDICADORES.map(({ titulo, valor }) => (
        <div
          key={titulo}
          role="group"
          aria-label={titulo}
          className="flex min-w-0 flex-col gap-1 rounded-xl border p-4"
        >
          <span className="text-sm text-muted-foreground">{titulo}</span>
          {resumen.data ? (
            <span className="font-heading text-2xl font-bold [overflow-wrap:anywhere] tabular-nums">
              {valor(resumen.data)}
            </span>
          ) : (
            <Skeleton className="h-8 w-24" />
          )}
        </div>
      ))}
    </div>
  )
}
