import { useState } from "react"

import type { Variante } from "@/api/catalogo"
import { SelectorCantidad } from "@/components/comunes/SelectorCantidad"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

import {
  MAX_POR_LINEA,
  useAgregarAlCarrito,
  useTieneCarrito,
} from "./useCarrito"

interface Props {
  variante: Variante
  nombreProducto: string
}

export function AgregarAlCarrito({ variante, nombreProducto }: Props) {
  const tieneCarrito = useTieneCarrito()
  const agregar = useAgregarAlCarrito()
  const [cantidad, setCantidad] = useState(1)

  if (!tieneCarrito || !variante.disponible) return null

  const alAgregar = () =>
    agregar.mutate(
      { idVariante: variante.idVariante, cantidad },
      {
        onSuccess: () => {
          setCantidad(1)
          toast.add({
            title: "Agregado al carrito",
            description: nombreProducto,
            type: "success",
          })
        },
      }
    )

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SelectorCantidad
        valor={cantidad}
        maximo={Math.min(variante.existenciaDisponible, MAX_POR_LINEA)}
        alCambiar={setCantidad}
      />
      <Button size="lg" disabled={agregar.isPending} onClick={alAgregar}>
        Agregar al carrito
      </Button>
    </div>
  )
}
