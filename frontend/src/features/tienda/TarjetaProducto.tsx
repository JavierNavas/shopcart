import { Link, useLocation } from "react-router"

import type { ProductoResumen } from "@/api/catalogo"
import { Badge } from "@/components/ui/badge"
import { formatearPrecio } from "@/lib/formato"

import { ImagenProducto } from "./ImagenProducto"

export function TarjetaProducto({ producto }: { producto: ProductoResumen }) {
  const { search } = useLocation()
  const { idProducto, nombre, categoria, precioDesde, precioHasta } = producto

  return (
    <li>
      <Link
        to={`/productos/${idProducto}`}
        state={{ catalogo: search }}
        className="group flex h-full flex-col overflow-hidden rounded-lg border bg-card focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
      >
        <div className="relative">
          <ImagenProducto src={producto.imagenUrl} alt={nombre} />
          {!producto.disponible && (
            <Badge variant="secondary" className="absolute top-2 left-2">
              Agotado
            </Badge>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3">
          <p className="text-xs text-muted-foreground">{categoria}</p>
          <h2 className="font-medium text-balance group-hover:text-(--azul) group-hover:underline">
            {nombre}
          </h2>
          <p className="mt-auto pt-1 font-heading text-lg font-bold text-(--azul)">
            {precioDesde < precioHasta && (
              <span className="text-sm font-medium text-muted-foreground">
                Desde{" "}
              </span>
            )}
            <span data-testid="precio">{formatearPrecio(precioDesde)}</span>
          </p>
        </div>
      </Link>
    </li>
  )
}
