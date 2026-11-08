import { ShoppingBag } from "lucide-react"
import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { contarArticulos } from "@/lib/formato"

import { useCarrito, useTieneCarrito } from "./useCarrito"

export function EnlaceCarrito() {
  const tieneCarrito = useTieneCarrito()
  const { data } = useCarrito()
  const cantidad = data?.resumen.cantidadArticulos ?? 0

  if (!tieneCarrito) return null

  return (
    <Link
      to="/carrito"
      aria-label={
        cantidad > 0 ? `Carrito, ${contarArticulos(cantidad)}` : "Carrito"
      }
      className={buttonVariants()}
    >
      <ShoppingBag data-icon="inline-start" />
      Carrito
      {cantidad > 0 && <Badge variant="secondary">{cantidad}</Badge>}
    </Link>
  )
}
