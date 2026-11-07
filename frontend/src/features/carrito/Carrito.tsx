import { Link } from "react-router"

import type { Carrito as DatosCarrito } from "@/api/carrito"
import { useSesion } from "@/auth/SesionProvider"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { SinPermiso } from "@/components/layout/SinPermiso"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { useLiberarReserva, usePagoEnDuda } from "@/features/compra/useCheckout"

import { ConfirmarVaciar } from "./ConfirmarVaciar"
import { CuponCarrito } from "./CuponCarrito"
import { FilaCarrito } from "./FilaCarrito"
import { ResumenCarrito } from "./ResumenCarrito"
import { useCarrito, useReleerAlVencer, useTieneCarrito } from "./useCarrito"

function ContinuarAlPago({ carrito }: { carrito: DatosCarrito }) {
  const sinVenta = carrito.lineas.some((l) => l.problema === "NO_DISPONIBLE")

  // La existencia la decide el API al reservar.
  if (sinVenta) {
    return (
      <p className="text-sm text-destructive">
        Quita lo que ya no está a la venta para continuar.
      </p>
    )
  }

  return (
    <Link to="/checkout" className={buttonVariants({ size: "lg" })}>
      Continuar al pago
    </Link>
  )
}

function ContenidoCarrito({ carrito }: { carrito: DatosCarrito }) {
  if (carrito.lineas.length === 0) {
    return (
      <EstadoVacio
        titulo="Tu carrito está vacío"
        descripcion="Agrega productos del catálogo para verlos aquí."
        accion={
          <Link to="/productos" className={buttonVariants()}>
            Ver productos
          </Link>
        }
      />
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-2">
        <ul aria-label="Productos del carrito">
          {carrito.lineas.map((linea) => (
            <FilaCarrito key={linea.idVariante} linea={linea} />
          ))}
        </ul>
        <div className="self-start">
          <ConfirmarVaciar />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <ResumenCarrito
          resumen={carrito.resumen}
          accion={<ContinuarAlPago carrito={carrito} />}
        />
        <CuponCarrito cupon={carrito.cupon} />
      </div>
    </div>
  )
}

function ReservaActiva({
  idCheckout,
  segundos,
}: {
  idCheckout: number
  segundos: number | null
}) {
  const liberar = useLiberarReserva()
  useReleerAlVencer(segundos)

  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        Tienes estos productos reservados. Si cambias el carrito, la reserva se
        libera.
        <span className="flex flex-wrap gap-2">
          <Link
            to={`/checkout/${idCheckout}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Continuar con mi reserva
          </Link>
          <Button
            variant="ghost"
            disabled={liberar.isPending}
            onClick={() => liberar.mutate(idCheckout)}
          >
            Liberar reserva
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  )
}

export function Carrito() {
  const { cargando } = useSesion()
  const tieneCarrito = useTieneCarrito()
  const carrito = useCarrito()
  const pagoEnDuda = usePagoEnDuda()
  const idReserva = carrito.data?.idCheckoutActivo ?? null

  if (!cargando && !tieneCarrito) return <SinPermiso />

  const sinDatos = !carrito.data
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="font-heading text-3xl font-bold">Tu carrito</h1>
      {pagoEnDuda !== null && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Tienes un pago sin confirmar. Revísalo antes de volver a pagar.
            <Link
              to={`/checkout/${pagoEnDuda}`}
              className={buttonVariants({ variant: "outline" })}
            >
              Revisar mi pago
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {pagoEnDuda === null && idReserva !== null && (
        <ReservaActiva
          idCheckout={idReserva}
          segundos={carrito.data?.segundosReserva ?? null}
        />
      )}
      {sinDatos && (carrito.isPending || carrito.isFetching) && <Cargando />}
      {sinDatos && carrito.isError && !carrito.isFetching && (
        <EstadoError
          error={carrito.error}
          reintentar={() => void carrito.refetch()}
        />
      )}
      {carrito.data && carrito.isError && !carrito.isFetching && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Los precios y existencias de esta página no están al día.
            <Button variant="outline" onClick={() => void carrito.refetch()}>
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {carrito.data && <ContenidoCarrito carrito={carrito.data} />}
    </div>
  )
}
