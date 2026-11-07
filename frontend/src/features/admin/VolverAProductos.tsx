import { ChevronLeft } from "lucide-react"
import { Link } from "react-router"

export function VolverAProductos() {
  return (
    <Link
      to="/panel/productos"
      className="inline-flex items-center gap-1 self-start text-sm font-medium text-(--azul) underline-offset-4 hover:underline"
    >
      <ChevronLeft className="size-4" />
      Productos
    </Link>
  )
}
