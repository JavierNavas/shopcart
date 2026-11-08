import { ArrowLeft } from "lucide-react"
import { useState } from "react"
import { Link, useLocation, useParams } from "react-router"

import type { Producto, Variante } from "@/api/catalogo"
import { codigoDeError } from "@/api/errores"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AgregarAlCarrito } from "@/features/carrito/AgregarAlCarrito"
import { formatearPrecio } from "@/lib/formato"
import { cn } from "@/lib/utils"

import { entero, MAX_ID } from "./filtros"
import { ImagenProducto } from "./ImagenProducto"
import { useProducto } from "./useCatalogo"

const POCAS_UNIDADES = 5

const etiquetaDe = (variante: Variante) =>
  Object.values(variante.atributos).join(" · ") || variante.sku

function ProductoNoExiste() {
  return (
    <div className="px-4 py-12 text-center">
      <h1 className="font-heading text-2xl font-bold">
        Este producto no existe
      </h1>
      <p className="mt-1 text-muted-foreground">
        Puede que ya no esté a la venta.
      </p>
      <Link
        to="/productos"
        className={cn(buttonVariants({ variant: "outline" }), "mt-4")}
      >
        Ver productos
      </Link>
    </div>
  )
}

function Galeria({ producto }: { producto: Producto }) {
  const [indice, setIndice] = useState(0)
  const { imagenes, nombre } = producto

  return (
    <div className="flex flex-col gap-2">
      <ImagenProducto
        src={imagenes[indice]}
        alt={nombre}
        className="rounded-lg border"
      />
      {imagenes.length > 1 && (
        <div className="flex gap-2">
          {imagenes.map((url, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ver imagen ${i + 1}`}
              aria-pressed={i === indice}
              onClick={() => setIndice(i)}
              className={cn(
                "w-16 overflow-hidden rounded-md border",
                i === indice && "border-(--azul)"
              )}
            >
              <ImagenProducto src={url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function FichaProducto({ producto }: { producto: Producto }) {
  const [idElegida, setIdElegida] = useState<number | null>(null)
  const { variantes } = producto
  const variante =
    variantes.find((v) => v.idVariante === idElegida) ??
    variantes.find((v) => v.disponible) ??
    variantes[0]

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{producto.categoria}</p>
        <h1 className="font-heading text-3xl font-bold text-balance">
          {producto.nombre}
        </h1>
      </div>

      {variante ? (
        <p
          data-testid="precio"
          className="font-heading text-3xl font-bold text-(--azul)"
        >
          {formatearPrecio(variante.precio)}
        </p>
      ) : (
        <Badge variant="secondary">No disponible</Badge>
      )}

      {variantes.length > 0 && (
        <ToggleGroup
          aria-label="Elige una opción"
          variant="outline"
          className="flex-wrap"
          value={variante ? [String(variante.idVariante)] : []}
          onValueChange={([id]) => {
            // Tocar la opción ya elegida no debe dejar el producto sin variante.
            if (id) setIdElegida(Number(id))
          }}
        >
          {variantes.map((v) => (
            <ToggleGroupItem
              key={v.idVariante}
              value={String(v.idVariante)}
              disabled={!v.disponible}
              className="data-pressed:bg-(--azul) data-pressed:text-white"
            >
              {etiquetaDe(v)}
              {!v.disponible && " · Agotado"}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {variante && (
        <p className="text-sm text-muted-foreground">
          {!variante.disponible
            ? "Agotado por ahora"
            : variante.existenciaDisponible <= POCAS_UNIDADES
              ? `Quedan ${variante.existenciaDisponible}`
              : "Disponible"}
          {` · SKU ${variante.sku}`}
        </p>
      )}

      {variante && (
        <AgregarAlCarrito
          key={variante.idVariante}
          variante={variante}
          nombreProducto={producto.nombre}
        />
      )}

      {producto.descripcion && <p>{producto.descripcion}</p>}
    </div>
  )
}

export function Detalle() {
  const { id } = useParams()
  const { state } = useLocation() as { state: { catalogo?: string } | null }
  const idProducto = entero(id, MAX_ID) ?? null
  const producto = useProducto(idProducto)

  if (
    idProducto === null ||
    codigoDeError(producto.error) === "NO_ENCONTRADO"
  ) {
    return <ProductoNoExiste />
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <Link
        to={{ pathname: "/productos", search: state?.catalogo ?? "" }}
        className={cn(buttonVariants({ variant: "ghost" }), "self-start")}
      >
        <ArrowLeft data-icon="inline-start" />
        Volver al catálogo
      </Link>
      {producto.isPending && <Cargando />}
      {producto.isError && !producto.data && (
        <EstadoError
          error={producto.error}
          reintentar={() => void producto.refetch()}
        />
      )}
      {producto.data && (
        <div className="grid gap-6 md:grid-cols-2">
          <Galeria producto={producto.data} />
          <FichaProducto producto={producto.data} />
        </div>
      )}
    </div>
  )
}
