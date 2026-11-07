import { zodResolver } from "@hookform/resolvers/zod"
import { useCallback, useEffect, useRef } from "react"
import { useForm } from "react-hook-form"
import { Link, useParams } from "react-router"

import type { Checkout } from "@/api/checkout"
import { codigoDeError, mensajeDeError } from "@/api/errores"
import { Campo } from "@/components/comunes/Campo"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { entero, MAX_ID } from "@/features/tienda/filtros"
import { formatearPrecio, formatearTiempo } from "@/lib/formato"

import { esquemaPago, type DatosFormularioPago } from "./esquemas"
import { debeOlvidarClave, leerIntento } from "./pagoEnCurso"
import { TextoDireccion } from "./TextoDireccion"
import { useCheckout, usePagar } from "./useCheckout"
import { useCuentaRegresiva } from "./useCuentaRegresiva"

const VolverAlCarrito = () => (
  <Link to="/carrito" className={buttonVariants({ variant: "outline" })}>
    Volver al carrito
  </Link>
)

function ResumenPago({ checkout }: { checkout: Checkout }) {
  const { resumen, lineas, cupon } = checkout

  return (
    <section
      aria-label="Resumen de la compra"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h2 className="font-heading text-xl font-bold">Tu compra</h2>
      <ul aria-label="Productos" className="flex flex-col gap-2 text-sm">
        {lineas.map((linea) => (
          <li key={linea.idVariante} className="flex justify-between gap-4">
            <span className="min-w-0">
              {linea.cantidad} × {linea.nombreProducto}
            </span>
            <span className="tabular-nums">
              {formatearPrecio(linea.totalLinea)}
            </span>
          </li>
        ))}
      </ul>
      <Separator />
      <dl className="flex flex-col gap-2">
        <div className="flex justify-between gap-4">
          <dt>Subtotal</dt>
          <dd className="tabular-nums">{formatearPrecio(resumen.subtotal)}</dd>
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
      </dl>
    </section>
  )
}

function FormularioPago({
  checkout,
  pagar,
}: {
  checkout: Checkout
  pagar: ReturnType<typeof usePagar>
}) {
  const { idCheckout, resumen } = checkout
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DatosFormularioPago>({
    resolver: zodResolver(esquemaPago),
    defaultValues: {
      ultimosDigitos: leerIntento(idCheckout)?.ultimosDigitos ?? "",
    },
  })

  const enviar = handleSubmit(({ ultimosDigitos }) =>
    pagar.mutate(
      { idCheckout, totalEsperado: resumen.total, ultimosDigitos },
      {
        onError: (error) => {
          if (codigoDeError(error) === "PAGO_RECHAZADO") {
            setError("ultimosDigitos", { message: mensajeDeError(error) })
          }
        },
      }
    )
  )

  const rechazada = codigoDeError(pagar.error) === "PAGO_RECHAZADO"
  const sinRemedio =
    pagar.isError && debeOlvidarClave(pagar.error) && !rechazada

  if (sinRemedio) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert variant="destructive">
          <AlertDescription>{mensajeDeError(pagar.error)}</AlertDescription>
        </Alert>
        <VolverAlCarrito />
      </div>
    )
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <FieldGroup>
        {pagar.isError && !rechazada && (
          <Alert variant="destructive">
            <AlertDescription>
              No pudimos confirmar el pago. Inténtalo de nuevo: no se te cobrará
              dos veces.
            </AlertDescription>
          </Alert>
        )}
        <Campo
          etiqueta="Últimos 4 dígitos de la tarjeta"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          readOnly={leerIntento(idCheckout) !== null}
          error={errors.ultimosDigitos}
          {...register("ultimosDigitos")}
        />
        <p className="text-sm text-muted-foreground">
          Pago simulado: se aprueba cualquier tarjeta, salvo la terminada en
          0000.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={pagar.isPending}>
            Pagar {formatearPrecio(resumen.total)}
          </Button>
          {!pagar.isPending && <VolverAlCarrito />}
        </div>
      </FieldGroup>
    </form>
  )
}

function Aviso({ titulo, descripcion }: Record<string, string>) {
  return (
    <EstadoVacio
      titulo={titulo}
      descripcion={descripcion}
      accion={<VolverAlCarrito />}
    />
  )
}

interface VistaProps {
  checkout: Checkout
  recibidoEn: number
  alVencer: () => void
}

function PagoActivo({ checkout, recibidoEn, alVencer }: VistaProps) {
  const restantes = useCuentaRegresiva(checkout.segundosRestantes, recibidoEn)
  const pagar = usePagar()
  // Un pago en curso conserva el formulario: su respuesta decide, no el contador.
  const vencio = restantes === 0 && !pagar.isPending

  // Quien decide es el servidor: pudo cobrarse justo antes de que el contador llegara a cero.
  useEffect(() => {
    if (vencio) alVencer()
  }, [vencio, alVencer])

  if (vencio && leerIntento(checkout.idCheckout)) {
    return (
      <EstadoVacio
        titulo="No pudimos confirmar tu pago"
        descripcion="Revisa tus pedidos antes de volver a pagar"
        accion={
          <Link to="/mis-pedidos" className={buttonVariants()}>
            Ver mis pedidos
          </Link>
        }
      />
    )
  }

  if (vencio) {
    return (
      <Aviso
        titulo="Tu reserva venció"
        descripcion="Las unidades volvieron a estar disponibles. Inicia el pago de nuevo desde tu carrito."
      />
    )
  }

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div>
          <h1 className="font-heading text-3xl font-bold">Pago</h1>
          <p role="timer" aria-live="off" className="text-muted-foreground">
            Tu reserva vence en{" "}
            <span className="font-medium text-foreground tabular-nums">
              {formatearTiempo(restantes)}
            </span>
          </p>
        </div>
        <section className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold">Entrega</h2>
          <TextoDireccion direccion={checkout.direccion} />
        </section>
        <FormularioPago checkout={checkout} pagar={pagar} />
      </div>
      <ResumenPago checkout={checkout} />
    </div>
  )
}

/** Se cobró y se perdió la respuesta: repetir con la misma clave devuelve el pedido, sin otro cobro. */
function RecuperarPedido({
  checkout,
  ultimosDigitos,
}: {
  checkout: Checkout
  ultimosDigitos: string
}) {
  const { mutate, isError, error } = usePagar()
  const { idCheckout, resumen } = checkout
  const solicitado = useRef(false)

  useEffect(() => {
    if (solicitado.current) return
    solicitado.current = true
    mutate({ idCheckout, totalEsperado: resumen.total, ultimosDigitos })
  }, [mutate, idCheckout, resumen.total, ultimosDigitos])

  if (isError) {
    return (
      <EstadoVacio
        titulo="Tu pago ya se registró"
        descripcion={mensajeDeError(error)}
        accion={
          <Link to="/mis-pedidos" className={buttonVariants()}>
            Ver mis pedidos
          </Link>
        }
      />
    )
  }
  return <Cargando />
}

function VistaCheckout({ checkout, recibidoEn, alVencer }: VistaProps) {
  if (checkout.estado === "Activo") {
    return (
      <PagoActivo
        checkout={checkout}
        recibidoEn={recibidoEn}
        alVencer={alVencer}
      />
    )
  }

  if (checkout.estado === "Pagado") {
    const intento = leerIntento(checkout.idCheckout)
    if (intento) {
      return (
        <RecuperarPedido
          checkout={checkout}
          ultimosDigitos={intento.ultimosDigitos}
        />
      )
    }
    return (
      <EstadoVacio
        titulo="Este pago ya se completó"
        descripcion="Encontrarás el pedido en tu historial."
        accion={
          <Link to="/mis-pedidos" className={buttonVariants()}>
            Ver mis pedidos
          </Link>
        }
      />
    )
  }

  if (checkout.estado === "Vencido") {
    return (
      <Aviso
        titulo="Tu reserva venció"
        descripcion="Inicia el pago de nuevo desde tu carrito."
      />
    )
  }

  return (
    <Aviso
      titulo="Este pago se canceló"
      descripcion="No se hizo ningún cobro. Inicia el pago de nuevo desde tu carrito."
    />
  )
}

export function Pago() {
  const { id } = useParams()
  const idCheckout = entero(id, MAX_ID) ?? null
  const checkout = useCheckout(idCheckout)
  const { refetch } = checkout
  const recargar = useCallback(() => void refetch(), [refetch])

  if (
    idCheckout === null ||
    codigoDeError(checkout.error) === "NO_ENCONTRADO"
  ) {
    return (
      <EstadoVacio
        titulo="Este pago no existe"
        descripcion="Puede que sea de otra cuenta o que el enlace esté incompleto."
        accion={<VolverAlCarrito />}
      />
    )
  }

  if (checkout.data) {
    return (
      <VistaCheckout
        checkout={checkout.data}
        recibidoEn={checkout.dataUpdatedAt}
        alVencer={recargar}
      />
    )
  }
  if (checkout.isPending || checkout.isFetching) return <Cargando />
  return (
    <EstadoError
      error={checkout.error}
      reintentar={() => void checkout.refetch()}
    />
  )
}
