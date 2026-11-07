import { ChevronLeft } from "lucide-react"
import { Link, useParams } from "react-router"

import { codigoDeError, mensajeDeError } from "@/api/errores"
import type { LineaPedido, PedidoDetalle } from "@/api/pedidos"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { InsigniaEstado } from "@/components/comunes/InsigniaEstado"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { entero, MAX_ID } from "@/features/tienda/filtros"
import { clientePuedeCancelar, ETIQUETAS_ESTADO } from "@/lib/estadosPedido"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { CancelarPedido } from "./CancelarPedido"
import { TextoDireccion } from "./TextoDireccion"
import { useCancelarPedido, usePedido } from "./usePedidos"

const volverALaLista = (
  <Link to="/mis-pedidos" className={buttonVariants({ variant: "outline" })}>
    Ver mis pedidos
  </Link>
)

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

function Historial({ cambios }: { cambios: PedidoDetalle["historial"] }) {
  return (
    <ol aria-label="Historial" className="flex flex-col gap-3 text-sm">
      {cambios.map((cambio) => (
        <li key={`${cambio.fecha}-${cambio.estadoNuevo}`}>
          <p className="font-medium">{ETIQUETAS_ESTADO[cambio.estadoNuevo]}</p>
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

function Resumen({ pedido }: { pedido: PedidoDetalle }) {
  const { resumen, cupon } = pedido

  return (
    <dl className="flex flex-col gap-2">
      <div className="flex justify-between gap-4">
        <dt>Subtotal</dt>
        <dd data-testid="subtotal" className="tabular-nums">
          {formatearPrecio(resumen.subtotal)}
        </dd>
      </div>
      {resumen.descuento > 0 && (
        <div className="flex justify-between gap-4">
          <dt>Descuento{cupon && ` (${cupon})`}</dt>
          <dd data-testid="descuento" className="tabular-nums">
            −{formatearPrecio(resumen.descuento)}
          </dd>
        </div>
      )}
      <div className="flex justify-between gap-4">
        <dt>Envío</dt>
        <dd data-testid="envio" className="tabular-nums">
          {resumen.costoEnvio > 0
            ? formatearPrecio(resumen.costoEnvio)
            : "Gratis"}
        </dd>
      </div>
      <Separator />
      <div className="flex items-baseline justify-between gap-4">
        <dt className="font-medium">Total</dt>
        <dd
          data-testid="total"
          className="font-heading text-2xl font-bold text-(--azul) tabular-nums"
        >
          {formatearPrecio(resumen.total)}
        </dd>
      </div>
      <div className="flex justify-between gap-4 text-sm text-muted-foreground">
        <dt>IVA incluido</dt>
        <dd data-testid="iva" className="tabular-nums">
          {formatearPrecio(resumen.iva)}
        </dd>
      </div>
    </dl>
  )
}

function VistaPedido({ pedido }: { pedido: PedidoDetalle }) {
  const cancelar = useCancelarPedido(pedido.idPedido)

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Link
            to="/mis-pedidos"
            className="inline-flex items-center gap-1 self-start text-sm font-medium text-(--azul) underline-offset-4 hover:underline"
          >
            <ChevronLeft className="size-4" />
            Mis pedidos
          </Link>
          <h1 className="font-heading text-3xl font-bold">
            Pedido {pedido.numeroPedido}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <InsigniaEstado estado={pedido.estado} />
            {formatearFecha(pedido.creadoEn)}
          </div>
        </div>

        {cancelar.isError && pedido.estado !== "Cancelado" && (
          <Alert variant="destructive">
            <AlertDescription>
              {mensajeDeError(cancelar.error)}
            </AlertDescription>
          </Alert>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-bold">Productos</h2>
          <ul aria-label="Productos" className="flex flex-col gap-3">
            {pedido.lineas.map((linea) => (
              <Linea key={linea.idPedidoDetalle} linea={linea} />
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold">Entrega</h2>
          <TextoDireccion direccion={pedido.direccion} />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-bold">Historial</h2>
          <Historial cambios={pedido.historial} />
        </section>
      </div>

      <aside className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="font-heading text-xl font-bold">Resumen</h2>
        <Resumen pedido={pedido} />
        {clientePuedeCancelar(pedido.estado) && (
          <CancelarPedido
            numeroPedido={pedido.numeroPedido}
            ocupado={cancelar.isPending}
            alConfirmar={() => cancelar.mutate()}
          />
        )}
      </aside>
    </div>
  )
}

export function DetallePedido() {
  const { id } = useParams()
  const idPedido = entero(id, MAX_ID) ?? null
  const pedido = usePedido(idPedido)

  if (idPedido === null || codigoDeError(pedido.error) === "NO_ENCONTRADO") {
    return (
      <EstadoVacio
        titulo="Este pedido no existe"
        descripcion="Puede que sea de otra cuenta o que el enlace esté incompleto."
        accion={volverALaLista}
      />
    )
  }

  if (pedido.data) return <VistaPedido pedido={pedido.data} />
  if (pedido.isFetching) return <Cargando />
  return (
    <EstadoError
      error={pedido.error}
      reintentar={() => void pedido.refetch()}
    />
  )
}
