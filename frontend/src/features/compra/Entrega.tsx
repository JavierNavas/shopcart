import { useState } from "react"
import { Link, useNavigate } from "react-router"

import type { Direccion } from "@/api/direcciones"
import { mensajeDeError } from "@/api/errores"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ResumenCarrito } from "@/features/carrito/ResumenCarrito"
import { useCarrito } from "@/features/carrito/useCarrito"

import { FormDireccion } from "./FormDireccion"
import { TextoDireccion } from "./TextoDireccion"
import { useIniciarCheckout } from "./useCheckout"
import { useDirecciones } from "./useDirecciones"

interface EleccionProps {
  direcciones: Direccion[]
  elegida: number
  alElegir: (idDireccion: number) => void
}

function ElegirDireccion({ direcciones, elegida, alElegir }: EleccionProps) {
  return (
    <RadioGroup
      aria-label="Dirección de entrega"
      value={String(elegida)}
      onValueChange={(valor) => alElegir(Number(valor))}
    >
      {direcciones.map((direccion) => (
        <label
          key={direccion.idDireccion}
          className="flex items-start gap-3 rounded-lg border p-4 has-data-checked:border-(--azul)"
        >
          <RadioGroupItem value={String(direccion.idDireccion)} />
          <TextoDireccion direccion={direccion} />
        </label>
      ))}
    </RadioGroup>
  )
}

export function Entrega() {
  const navegar = useNavigate()
  const carrito = useCarrito()
  const direcciones = useDirecciones()
  const iniciar = useIniciarCheckout()
  const [idElegida, setIdElegida] = useState<number>()
  const [agregando, setAgregando] = useState(false)

  const cargando = carrito.isPending || direcciones.isPending
  const fallida = carrito.isError ? carrito : direcciones
  const lista = direcciones.data
  const elegida = lista?.find((d) => d.idDireccion === idElegida) ?? lista?.[0]
  const verFormulario = agregando || lista?.length === 0

  const reservar = (idDireccion: number) =>
    iniciar.mutate(idDireccion, {
      onSuccess: ({ idCheckout }) =>
        void navegar(`/checkout/${idCheckout}`, { replace: true }),
    })

  if (cargando) return <Cargando />
  if (fallida.isError && !(carrito.data && lista)) {
    return (
      <EstadoError
        error={fallida.error}
        reintentar={() => void fallida.refetch()}
      />
    )
  }
  if (!carrito.data || !lista) return null

  if (carrito.data.lineas.length === 0) {
    return (
      <EstadoVacio
        titulo="Tu carrito está vacío"
        descripcion="Agrega productos antes de pagar."
        accion={
          <Link to="/productos" className={buttonVariants()}>
            Ver productos
          </Link>
        }
      />
    )
  }

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-6 lg:grid-cols-[1fr_22rem]">
      <section className="flex min-w-0 flex-col gap-4">
        <h1 className="font-heading text-3xl font-bold">
          Dirección de entrega
        </h1>

        {iniciar.isError && (
          <Alert variant="destructive">
            <AlertDescription>
              {mensajeDeError(iniciar.error)}{" "}
              <Link to="/carrito" className="underline">
                Volver al carrito
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {elegida && lista.length > 0 && (
          <ElegirDireccion
            direcciones={lista}
            elegida={elegida.idDireccion}
            alElegir={setIdElegida}
          />
        )}

        {verFormulario ? (
          <FormDireccion
            alGuardar={({ idDireccion }) => {
              setIdElegida(idDireccion)
              setAgregando(false)
            }}
            alCancelar={
              lista.length > 0 ? () => setAgregando(false) : undefined
            }
          />
        ) : (
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => setAgregando(true)}
          >
            Agregar otra dirección
          </Button>
        )}
      </section>

      <ResumenCarrito
        resumen={carrito.data.resumen}
        accion={
          elegida && (
            <Button
              size="lg"
              disabled={iniciar.isPending}
              onClick={() => reservar(elegida.idDireccion)}
            >
              Reservar y pagar
            </Button>
          )
        }
      />
    </div>
  )
}
