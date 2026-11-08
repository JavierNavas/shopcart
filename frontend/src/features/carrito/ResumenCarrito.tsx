import type { ReactNode } from "react"

import type { Carrito } from "@/api/carrito"
import { Separator } from "@/components/ui/separator"
import { contarArticulos, formatearPrecio } from "@/lib/formato"

interface Props extends Pick<Carrito, "resumen"> {
  accion?: ReactNode
}

export function ResumenCarrito({ resumen, accion }: Props) {
  return (
    <section
      aria-label="Resumen de la compra"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h2 className="font-heading text-xl font-bold">Resumen</h2>
      <dl className="flex flex-col gap-2">
        <div className="flex justify-between gap-4">
          <dt>Subtotal ({contarArticulos(resumen.cantidadArticulos)})</dt>
          <dd className="tabular-nums">{formatearPrecio(resumen.subtotal)}</dd>
        </div>
        {resumen.descuento > 0 && (
          <div className="flex justify-between gap-4">
            <dt>Descuento</dt>
            <dd data-testid="descuento" className="tabular-nums">
              −{formatearPrecio(resumen.descuento)}
            </dd>
          </div>
        )}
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
      <p className="text-sm text-muted-foreground">
        El envío se calcula al pagar.
      </p>
      {accion}
    </section>
  )
}
