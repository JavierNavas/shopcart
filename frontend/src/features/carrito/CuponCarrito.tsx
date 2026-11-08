import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Link } from "react-router"

import type { Carrito } from "@/api/carrito"
import { mensajeDeError } from "@/api/errores"
import { useSesion } from "@/auth/SesionProvider"
import { Campo } from "@/components/comunes/Campo"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { esquemaCupon, mensajeProblemaCupon, type DatosCupon } from "./cupon"
import { useAplicarCupon, useQuitarCupon } from "./useCarrito"

const DESTINO_TRAS_ENTRAR = { desde: "/carrito" }

function FormularioCupon() {
  const aplicar = useAplicarCupon()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DatosCupon>({ resolver: zodResolver(esquemaCupon) })

  const enviar = handleSubmit(({ codigo }) =>
    aplicar.mutate(codigo, {
      onError: (error) =>
        setError("codigo", { message: mensajeDeError(error) }),
    })
  )

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <FieldGroup>
        <Campo
          etiqueta="Código de cupón"
          autoComplete="off"
          autoCapitalize="characters"
          error={errors.codigo}
          {...register("codigo")}
        />
        <Button type="submit" variant="outline" disabled={aplicar.isPending}>
          Aplicar
        </Button>
      </FieldGroup>
    </form>
  )
}

function CuponAplicado({ cupon }: { cupon: NonNullable<Carrito["cupon"]> }) {
  const quitar = useQuitarCupon()

  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="font-medium break-words">Cupón {cupon.codigo}</p>
        {cupon.problema && (
          <p className="text-sm text-destructive">
            {mensajeProblemaCupon(cupon.problema)} No se aplica el descuento.
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        disabled={quitar.isPending}
        onClick={() => quitar.mutate()}
      >
        Quitar cupón
      </Button>
    </div>
  )
}

export function CuponCarrito({ cupon }: Pick<Carrito, "cupon">) {
  const { usuario } = useSesion()

  return (
    <section aria-label="Cupón" className="rounded-lg border p-4">
      {!usuario ? (
        <p className="text-sm text-muted-foreground">
          ¿Tienes un cupón?{" "}
          <Link
            to="/entrar"
            state={DESTINO_TRAS_ENTRAR}
            className="font-medium text-(--azul) underline"
          >
            Inicia sesión
          </Link>{" "}
          para usarlo.
        </p>
      ) : cupon ? (
        <CuponAplicado cupon={cupon} />
      ) : (
        <FormularioCupon />
      )}
    </section>
  )
}
