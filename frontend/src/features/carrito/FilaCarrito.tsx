import { Trash2 } from "lucide-react"

import type { LineaCarrito } from "@/api/carrito"
import { SelectorCantidad } from "@/components/comunes/SelectorCantidad"
import { Button } from "@/components/ui/button"
import { ImagenProducto } from "@/features/tienda/ImagenProducto"
import { formatearPrecio } from "@/lib/formato"

import {
  MAX_POR_LINEA,
  useCambiarCantidad,
  useCarritoOcupado,
  useQuitarDelCarrito,
} from "./useCarrito"

const mensajeProblema = ({ problema, existenciaDisponible }: LineaCarrito) => {
  if (problema === "NO_DISPONIBLE") {
    return "Ya no está a la venta. Quítalo para continuar."
  }
  if (problema !== "EXISTENCIA_INSUFICIENTE") return null
  return existenciaDisponible > 0
    ? `Solo quedan ${existenciaDisponible}.`
    : "Se agotó. Quítalo para continuar."
}

export function FilaCarrito({ linea }: { linea: LineaCarrito }) {
  const cambiar = useCambiarCantidad()
  const quitar = useQuitarDelCarrito()
  const ocupada = useCarritoOcupado()
  const { idVariante, existenciaDisponible, problema } = linea
  const aviso = mensajeProblema(linea)
  const fijarCantidad = (cantidad: number) =>
    cambiar.mutate({ idVariante, cantidad })

  return (
    <li className="grid grid-cols-[5rem_1fr] gap-3 border-b py-4 last:border-b-0">
      <ImagenProducto
        src={linea.imagenUrl}
        alt=""
        className="rounded-md border"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-pretty">{linea.nombreProducto}</p>
            <p className="text-sm text-muted-foreground">
              {[...Object.values(linea.atributos), linea.sku].join(" · ")}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Quitar ${linea.nombreProducto}`}
            disabled={ocupada}
            onClick={() => quitar.mutate(idVariante)}
          >
            <Trash2 />
          </Button>
        </div>

        {aviso && <p className="text-sm text-destructive">{aviso}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {problema === null && (
            <SelectorCantidad
              producto={linea.nombreProducto}
              valor={linea.cantidad}
              maximo={Math.min(existenciaDisponible, MAX_POR_LINEA)}
              alCambiar={fijarCantidad}
              deshabilitado={ocupada}
            />
          )}
          {problema === "EXISTENCIA_INSUFICIENTE" &&
            existenciaDisponible > 0 && (
              <Button
                variant="outline"
                disabled={ocupada}
                onClick={() => fijarCantidad(existenciaDisponible)}
              >
                Ajustar a {existenciaDisponible}
              </Button>
            )}
          {problema !== "NO_DISPONIBLE" && (
            <p className="ml-auto text-right">
              <span className="block text-sm text-muted-foreground">
                {formatearPrecio(linea.precioUnitario)} c/u
              </span>
              <span className="font-medium tabular-nums">
                {formatearPrecio(linea.totalLinea)}
              </span>
            </p>
          )}
        </div>
      </div>
    </li>
  )
}
