import { useState } from "react"
import { Link, useLocation, useParams } from "react-router"

import { codigoDeError, mensajeDeError, pudoAplicarse } from "@/api/errores"
import type {
  DatosDevolucion,
  EstadoPedido,
  PedidoDetalle,
} from "@/api/pedidos"
import { Cargando } from "@/components/comunes/Cargando"
import { EnlaceVolver } from "@/components/comunes/EnlaceVolver"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { InsigniaEstado } from "@/components/comunes/InsigniaEstado"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import {
  HistorialPedido,
  ProductosPedido,
} from "@/features/compra/PartesPedido"
import { ResumenMontos } from "@/features/compra/ResumenMontos"
import { TextoDireccion } from "@/features/compra/TextoDireccion"
import { usePedido } from "@/features/compra/usePedidos"
import { entero, MAX_ID } from "@/features/tienda/filtros"
import {
  admiteDevolucion,
  ETIQUETAS_ESTADO,
  operadorPuedeCancelar,
  siguienteEstado,
} from "@/lib/estadosPedido"
import { filtrosDeRegreso } from "@/lib/filtrosRegreso"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { DialogoDevolucion } from "./DialogoDevolucion"
import { DialogoEstado } from "./DialogoEstado"
import { useCambiarEstado, useRegistrarDevolucion } from "./useOperacion"

/** Una devolución no es idempotente: repetirla a ciegas podría duplicar el reintegro. */
const RESULTADO_INCIERTO =
  "No pudimos confirmar el resultado y la devolución pudo haberse registrado. Revisa el pedido antes de repetirla."

function textoDeFallo(deEstado: Error | null, deDevolucion: Error | null) {
  if (deEstado) return mensajeDeError(deEstado)
  if (!deDevolucion) return undefined
  return pudoAplicarse(deDevolucion)
    ? RESULTADO_INCIERTO
    : mensajeDeError(deDevolucion)
}

function Devoluciones({ pedido }: { pedido: PedidoDetalle }) {
  const nombreDe = (idPedidoDetalle: number) =>
    pedido.lineas.find((l) => l.idPedidoDetalle === idPedidoDetalle)
      ?.nombreProducto

  return (
    <ul aria-label="Devoluciones" className="flex flex-col gap-3 text-sm">
      {pedido.devoluciones.map((devolucion) => (
        <li key={devolucion.idDevolucion}>
          <p className="flex justify-between gap-4 font-medium">
            <span className="[overflow-wrap:anywhere]">
              {devolucion.motivo}
            </span>
            <span className="tabular-nums">
              {formatearPrecio(devolucion.montoReintegro)}
            </span>
          </p>
          {devolucion.lineas.map((linea) => (
            <p key={linea.idPedidoDetalle} className="text-muted-foreground">
              {linea.cantidad} × {nombreDe(linea.idPedidoDetalle)}
            </p>
          ))}
          <p className="text-muted-foreground">
            {formatearFecha(devolucion.creadoEn)}
          </p>
        </li>
      ))}
    </ul>
  )
}

function VistaPedido({ pedido }: { pedido: PedidoDetalle }) {
  const { state } = useLocation()
  const filtros = filtrosDeRegreso(state)
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState(false)
  const [destino, setDestino] = useState<EstadoPedido>("Cancelado")
  const [devolviendo, setDevolviendo] = useState(false)
  const cambiar = useCambiarEstado(pedido.idPedido)
  const devolver = useRegistrarDevolucion(pedido.idPedido)
  const siguiente = siguienteEstado(pedido.estado)
  const fallo = textoDeFallo(cambiar.error, devolver.error)

  const olvidarFallo = () => {
    cambiar.reset()
    devolver.reset()
  }

  const preparar = (estado: EstadoPedido) => {
    olvidarFallo()
    setDestino(estado)
    setAbierto(true)
  }

  const confirmar = (comentario?: string) =>
    cambiar.mutate(
      { estado: destino, comentario },
      {
        onSuccess: () => {
          toast.add({ title: `Pedido en ${ETIQUETAS_ESTADO[destino]}` })
        },
        // Tanto si salió bien como si no, la pantalla ya muestra el estado real.
        onSettled: () => setAbierto(false),
      }
    )

  const guardarDevolucion = (datos: DatosDevolucion) =>
    devolver.mutate(datos, {
      onSuccess: () => {
        toast.add({ title: "Devolución registrada" })
      },
      onSettled: () => setDevolviendo(false),
    })

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-1">
          <EnlaceVolver a={`/panel/pedidos${filtros}`} texto="Pedidos" />
          <h1 className="font-heading text-3xl font-bold">
            Pedido {pedido.numeroPedido}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <InsigniaEstado estado={pedido.estado} />
            {formatearFecha(pedido.creadoEn)}
          </div>
        </div>

        {fallo && (
          <Alert variant="destructive">
            <AlertDescription>{fallo}</AlertDescription>
          </Alert>
        )}

        <section className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold">Cliente</h2>
          <p className="[overflow-wrap:anywhere]">{pedido.cliente.nombre}</p>
          <p className="text-sm [overflow-wrap:anywhere] text-muted-foreground">
            {pedido.cliente.correo}
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-bold">Productos</h2>
          <ProductosPedido lineas={pedido.lineas} />
        </section>

        <section className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold">Entrega</h2>
          <TextoDireccion direccion={pedido.direccion} />
        </section>

        {pedido.devoluciones.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-heading text-xl font-bold">Devoluciones</h2>
            <Devoluciones pedido={pedido} />
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-bold">Historial</h2>
          <HistorialPedido cambios={pedido.historial} />
        </section>
      </div>

      <aside className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="font-heading text-xl font-bold">Resumen</h2>
        <ResumenMontos resumen={pedido.resumen} cupon={pedido.cupon} />
        {siguiente && (
          <Button onClick={() => preparar(siguiente)}>
            Pasar a {ETIQUETAS_ESTADO[siguiente]}
          </Button>
        )}
        {operadorPuedeCancelar(pedido.estado) && (
          <Button variant="outline" onClick={() => preparar("Cancelado")}>
            Cancelar pedido
          </Button>
        )}
        {admiteDevolucion(pedido.estado) && (
          <Button
            variant="outline"
            onClick={() => {
              olvidarFallo()
              setDevolviendo(true)
            }}
          >
            Registrar devolución
          </Button>
        )}
      </aside>

      <DialogoEstado
        numeroPedido={pedido.numeroPedido}
        destino={destino}
        abierto={abierto}
        ocupado={cambiar.isPending}
        alCerrar={() => setAbierto(false)}
        alConfirmar={confirmar}
      />
      <DialogoDevolucion
        numeroPedido={pedido.numeroPedido}
        lineas={pedido.lineas}
        abierto={devolviendo}
        ocupado={devolver.isPending}
        alCerrar={() => setDevolviendo(false)}
        alGuardar={guardarDevolucion}
      />
    </div>
  )
}

export function DetalleOperacion() {
  const { id } = useParams()
  const idPedido = entero(id, MAX_ID) ?? null
  const pedido = usePedido(idPedido)

  if (idPedido === null || codigoDeError(pedido.error) === "NO_ENCONTRADO") {
    return (
      <EstadoVacio
        titulo="Este pedido no existe"
        descripcion="Puede que el enlace esté incompleto."
        accion={
          <Link
            to="/panel/pedidos"
            className={buttonVariants({ variant: "outline" })}
          >
            Volver a pedidos
          </Link>
        }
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
