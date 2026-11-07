import { useState } from "react"
import { Link } from "react-router"

import type { Variante } from "@/api/catalogo"
import { SelectorCantidad } from "@/components/comunes/SelectorCantidad"
import { Button } from "@/components/ui/button"

import {
  MAX_POR_LINEA,
  useAgregarAlCarrito,
  useCarrito,
  useTieneCarrito,
} from "./useCarrito"

interface Props {
  variante: Variante
  nombreProducto: string
}

export function AgregarAlCarrito({ variante, nombreProducto }: Props) {
  const tieneCarrito = useTieneCarrito()
  const { data: carrito } = useCarrito()
  const agregar = useAgregarAlCarrito()
  const [elegida, setElegida] = useState(1)

  const linea = carrito?.lineas.find(
    (l) => l.idVariante === variante.idVariante
  )
  if (!tieneCarrito || (!variante.disponible && !linea)) return null

  // El API suma a lo que ya hay, así que el límite es lo que aún cabe. La línea del carrito ya cuenta
  // la reserva propia a favor; la tienda no, porque es el mismo número para todos.
  const { idVariante } = variante
  const disponible =
    linea?.existenciaDisponible ?? variante.existenciaDisponible
  const maximo = Math.min(disponible, MAX_POR_LINEA) - (linea?.cantidad ?? 0)

  if (maximo <= 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Ya tienes en tu carrito todas las unidades disponibles.{" "}
        <Link to="/carrito" className="font-medium text-(--azul) underline">
          Ver carrito
        </Link>
      </p>
    )
  }

  // La existencia puede bajar después de elegir.
  const cantidad = Math.min(elegida, maximo)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SelectorCantidad
        producto={nombreProducto}
        valor={cantidad}
        maximo={maximo}
        alCambiar={setElegida}
        deshabilitado={agregar.isPending}
      />
      <Button
        size="lg"
        disabled={agregar.isPending}
        onClick={() =>
          agregar.mutate(
            { idVariante, cantidad, nombreProducto },
            { onSuccess: () => setElegida(1) }
          )
        }
      >
        Agregar al carrito
      </Button>
    </div>
  )
}
