import { SlidersHorizontal } from "lucide-react"
import { useState } from "react"
import { Navigate } from "react-router"

import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { contarProductos } from "@/lib/formato"

import { ORDENES, PRODUCTOS_POR_PAGINA, type Orden } from "./filtros"
import { Paginacion } from "./Paginacion"
import { PanelFiltros } from "./PanelFiltros"
import { TarjetaProducto } from "./TarjetaProducto"
import { useFiltrosCatalogo, useProductos } from "./useCatalogo"

const claseRejilla =
  "grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-4"

function ListaCargando() {
  return (
    <div aria-label="Cargando productos" role="status" className={claseRejilla}>
      {Array.from({ length: PRODUCTOS_POR_PAGINA }, (_, i) => (
        <Skeleton key={i} className="aspect-[3/4] w-full" />
      ))}
    </div>
  )
}

export function Catalogo() {
  const { filtros, buscarCon, cambiar, limpiar } = useFiltrosCatalogo()
  const productos = useProductos(filtros)
  const [panelAbierto, setPanelAbierto] = useState(false)

  const total = productos.data?.total ?? 0
  const items = productos.data?.items ?? []
  const ultima = Math.ceil(total / PRODUCTOS_POR_PAGINA)
  const paginaFueraDeRango =
    !productos.isPlaceholderData && items.length === 0 && total > 0

  // Con la URL de una página que ya no existe se muestra la última que sí hay.
  if (paginaFueraDeRango) {
    return <Navigate to={{ search: buscarCon({ page: ultima }) }} replace />
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:grid-cols-[14rem_1fr]">
      <aside aria-label="Filtros" className="hidden md:block">
        <PanelFiltros />
      </aside>

      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-2xl font-bold">Productos</h1>
          <p className="text-sm text-muted-foreground">
            {productos.data && contarProductos(total)}
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Sheet open={panelAbierto} onOpenChange={setPanelAbierto}>
              <SheetTrigger
                render={<Button variant="outline" className="md:hidden" />}
              >
                <SlidersHorizontal data-icon="inline-start" />
                Filtros
              </SheetTrigger>
              <SheetContent side="left" className="overflow-y-auto p-4">
                <SheetTitle>Filtros</SheetTitle>
                <PanelFiltros alElegir={() => setPanelAbierto(false)} />
              </SheetContent>
            </Sheet>
            <Select
              items={ORDENES}
              value={filtros.orden}
              onValueChange={(orden: Orden | null) => {
                if (orden) cambiar({ orden })
              }}
            >
              <SelectTrigger aria-label="Ordenar por" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {ORDENES.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {productos.isPending && <ListaCargando />}
        {productos.isError && !productos.data && !productos.isFetching && (
          <EstadoError
            error={productos.error}
            reintentar={() => void productos.refetch()}
          />
        )}
        {productos.isError && !productos.data && productos.isFetching && (
          <ListaCargando />
        )}
        {productos.data && total === 0 && (
          <EstadoVacio
            titulo="No encontramos productos con esos filtros"
            descripcion="Prueba con otras palabras o quita algún filtro."
            accion={
              <Button variant="outline" onClick={limpiar}>
                Limpiar filtros
              </Button>
            }
          />
        )}
        {items.length > 0 && (
          <>
            <ul
              aria-label="Productos"
              aria-busy={productos.isPlaceholderData}
              className={claseRejilla}
            >
              {items.map((producto) => (
                <TarjetaProducto
                  key={producto.idProducto}
                  producto={producto}
                />
              ))}
            </ul>
            <Paginacion
              pagina={filtros.page}
              ultima={ultima}
              enlaceA={(page) => buscarCon({ page })}
            />
          </>
        )}
      </section>
    </div>
  )
}
