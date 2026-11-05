import { Link } from "react-router"

import { EstadoError } from "@/components/comunes/EstadoError"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { contarProductos } from "@/lib/formato"
import { cn } from "@/lib/utils"

import { useCategorias } from "./useCatalogo"

function Categorias() {
  const categorias = useCategorias()

  if (categorias.isError && !categorias.data) {
    return (
      <EstadoError
        error={categorias.error}
        reintentar={() => void categorias.refetch()}
      />
    )
  }

  return (
    <nav
      aria-label="Comprar por categoría"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6"
    >
      {categorias.isPending &&
        Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      {categorias.data?.map(({ idCategoria, nombre, cantidadProductos }) => (
        <Link
          key={idCategoria}
          to={`/productos?categoria=${idCategoria}`}
          className="flex flex-col rounded-lg border bg-card p-3 hover:border-(--azul)"
        >
          <span className="font-heading text-lg font-bold">{nombre}</span>
          <span className="text-sm text-muted-foreground">
            {contarProductos(cantidadProductos)}
          </span>
        </Link>
      ))}
    </nav>
  )
}

export function Portada() {
  return (
    <>
      <section className="bg-(--azul) text-white">
        <div className="mx-auto grid max-w-7xl md:grid-cols-[1fr_1.1fr]">
          <div className="px-4 py-8 md:py-10">
            <h1 className="font-heading text-4xl font-bold text-balance md:text-5xl">
              Lo que necesitas, también en línea
            </h1>
            <p className="mt-3 max-w-md">
              Pide desde tu teléfono y recíbelo en casa. Envío gratis desde
              Q250.
            </p>
            <Link
              to="/productos"
              className={cn(buttonVariants({ size: "lg" }), "mt-5")}
            >
              Ver productos
            </Link>
          </div>
          <img
            src="/estacion.jpg"
            alt="Estación Don Arturo"
            className="hidden h-full max-h-72 w-full object-cover object-[50%_40%] md:block"
          />
        </div>
        <div className="cinta-marca" />
      </section>
      <section className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8">
        <h2 className="font-heading text-2xl font-bold">
          Compra por categoría
        </h2>
        <Categorias />
      </section>
    </>
  )
}
