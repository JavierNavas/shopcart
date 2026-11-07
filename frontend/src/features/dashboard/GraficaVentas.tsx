import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts"

import type { Agrupacion, Periodo, VentaPeriodo } from "@/api/reportes"
import { formatearPrecio } from "@/lib/formato"

import { etiquetaPeriodo, tituloPeriodo } from "./filtrosDashboard"

/** Con más puntos se tocarían entre sí. */
const MAX_PUNTOS_VISIBLES = 16

const montoCorto = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})

interface Props {
  ventas: VentaPeriodo[]
  agrupacion: Agrupacion
  rango: Periodo
}

function Detalle({
  active,
  payload,
  agrupacion,
  rango,
}: TooltipContentProps & { agrupacion: Agrupacion; rango: Periodo }) {
  const venta = payload?.[0]?.payload as VentaPeriodo | undefined
  if (!active || !venta) return null

  return (
    <div className="flex flex-col gap-0.5 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <span className="text-muted-foreground">
        {tituloPeriodo(venta.periodo, agrupacion, rango)}
      </span>
      <span className="text-sm font-bold tabular-nums">
        {formatearPrecio(venta.ventasNetas)}
      </span>
      <span className="text-muted-foreground">
        {venta.pedidos} {venta.pedidos === 1 ? "pedido" : "pedidos"}
      </span>
    </div>
  )
}

export default function GraficaVentas({ ventas, agrupacion, rango }: Props) {
  const conPuntos = ventas.length <= MAX_PUNTOS_VISIBLES

  return (
    <div
      role="img"
      aria-label={`Ventas netas de ${ventas.length} periodos; el detalle está en la vista de tabla`}
      className="h-64 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={ventas}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="periodo"
            tickFormatter={(periodo: string) =>
              etiquetaPeriodo(periodo, agrupacion, rango)
            }
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            minTickGap={24}
          />
          <YAxis
            width={44}
            tickFormatter={(monto: number) => `Q${montoCorto.format(monto)}`}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
          />
          <Tooltip
            content={(props) => (
              <Detalle {...props} agrupacion={agrupacion} rango={rango} />
            )}
            cursor={{ stroke: "var(--muted-foreground)" }}
          />
          <Area
            type="monotone"
            dataKey="ventasNetas"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.12}
            dot={conPuntos ? { r: 4, fill: "var(--chart-1)" } : false}
            activeDot={{ r: 5, stroke: "var(--background)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
