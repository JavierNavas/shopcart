import type { LineaPedido, PedidoDetalle } from "@/api/pedidos"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

function Linea({ linea }: { linea: LineaPedido }) {
  return (
    <li className="flex justify-between gap-4 text-sm">
      <div className="min-w-0">
        <p className="font-medium">{linea.nombreProducto}</p>
        <p className="text-muted-foreground">
          {linea.descripcionVariante} · SKU {linea.sku}
        </p>
        <p className="text-muted-foreground tabular-nums">
          {linea.cantidad} × {formatearPrecio(linea.precioUnitario)}
          {linea.descuentoLinea > 0 &&
            ` · −${formatearPrecio(linea.descuentoLinea)}`}
        </p>
        {linea.cantidadDevuelta > 0 && (
          <p className="text-muted-foreground">
            Devueltas: {linea.cantidadDevuelta}
          </p>
        )}
      </div>
      <span className="tabular-nums">{formatearPrecio(linea.totalLinea)}</span>
    </li>
  )
}

export function HistorialPedido({
  cambios,
}: {
  cambios: PedidoDetalle["historial"]
}) {
  return (
    <ol aria-label="Historial" className="flex flex-col gap-3 text-sm">
      {cambios.map((cambio) => (
        <li key={`${cambio.fecha}-${cambio.estadoNuevo}`}>
          <p className="font-medium">
            {cambio.estadoAnterior &&
              `${ETIQUETAS_ESTADO[cambio.estadoAnterior]} → `}
            {ETIQUETAS_ESTADO[cambio.estadoNuevo]}
          </p>
          {cambio.comentario && <p>{cambio.comentario}</p>}
          <p className="text-muted-foreground">
            {formatearFecha(cambio.fecha)} ·{" "}
            {cambio.usuario?.nombre ?? "Sistema"}
          </p>
        </li>
      ))}
    </ol>
  )
}

export function ProductosPedido({ lineas }: { lineas: LineaPedido[] }) {
  return (
    <ul aria-label="Productos" className="flex flex-col gap-3">
      {lineas.map((linea) => (
        <Linea key={linea.idPedidoDetalle} linea={linea} />
      ))}
    </ul>
  )
}
