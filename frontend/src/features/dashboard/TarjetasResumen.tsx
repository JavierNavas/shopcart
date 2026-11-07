import type { Periodo, Resumen } from "@/api/reportes"
import { Skeleton } from "@/components/ui/skeleton"
import { formatearPrecio } from "@/lib/formato"

import { ContenidoReporte } from "./ContenidoReporte"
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

const Tarjetas = ({ resumen }: { resumen?: Resumen }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {INDICADORES.map(({ titulo, valor }) => (
      <div
        key={titulo}
        role="group"
        aria-label={titulo}
        className="flex min-w-0 flex-col gap-1 rounded-xl border p-4"
      >
        <span className="text-sm text-muted-foreground">{titulo}</span>
        {resumen ? (
          <span className="font-heading text-2xl font-bold [overflow-wrap:anywhere] tabular-nums">
            {valor(resumen)}
          </span>
        ) : (
          <Skeleton className="h-8 w-24" />
        )}
      </div>
    ))}
  </div>
)

export function TarjetasResumen({ periodo }: { periodo: Periodo }) {
  const resumen = useResumen(periodo)

  return (
    <ContenidoReporte consulta={resumen} cargando={<Tarjetas />}>
      {(datos) => <Tarjetas resumen={datos} />}
    </ContenidoReporte>
  )
}
