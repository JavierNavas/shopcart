import { Separator } from "@/components/ui/separator"
import { formatearPrecio } from "@/lib/formato"

interface Props {
  resumen: {
    subtotal: number
    descuento: number
    costoEnvio: number
    total: number
    iva?: number
  }
  cupon: string | null
}

/** Los montos del pago y del pedido: los calcula la base, aquí solo se muestran. */
export function ResumenMontos({ resumen, cupon }: Props) {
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
      {resumen.iva !== undefined && (
        <div className="flex justify-between gap-4 text-sm text-muted-foreground">
          <dt>IVA incluido</dt>
          <dd data-testid="iva" className="tabular-nums">
            {formatearPrecio(resumen.iva)}
          </dd>
        </div>
      )}
    </dl>
  )
}
