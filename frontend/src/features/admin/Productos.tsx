import { Pencil, Plus, Search } from "lucide-react"
import type { FormEvent } from "react"
import { Link } from "react-router"

import type { ProductoAdminResumen } from "@/api/adminCatalogo"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { Cargando } from "@/components/comunes/Cargando"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { EliminarProducto } from "./EliminarProducto"
import { PRODUCTOS_POR_PAGINA, type FiltrosProductos } from "./filtrosProductos"
import { useCategoriasAdmin } from "./useCategoriasAdmin"
import { useFiltrosProductos, useProductosAdmin } from "./useProductosAdmin"

const TODAS = "todas"

const EstadoProducto = ({ activo }: { activo: boolean }) => (
  <Badge variant={activo ? "secondary" : "outline"}>
    {activo ? "Activo" : "Inactivo"}
  </Badge>
)

function rangoDePrecio({ precioDesde, precioHasta }: ProductoAdminResumen) {
  const desde = formatearPrecio(precioDesde)
  return (
    <>
      <span data-testid="precio-desde">{desde}</span>
      {precioHasta > precioDesde && ` a ${formatearPrecio(precioHasta)}`}
    </>
  )
}

const COLUMNAS: Columna<ProductoAdminResumen>[] = [
  {
    id: "nombre",
    titulo: "Nombre",
    ordenable: true,
    celda: (p) => (
      <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere] whitespace-normal">
        {p.nombre}
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:hidden">
          <EstadoProducto activo={p.activo} />
          {p.categoria}
        </span>
      </div>
    ),
  },
  {
    id: "categoria",
    titulo: "Categoría",
    soloEscritorio: true,
    celda: (p) => (
      <span className="[overflow-wrap:anywhere] whitespace-normal">
        {p.categoria}
      </span>
    ),
  },
  {
    id: "precio",
    titulo: "Precio",
    ordenable: true,
    derecha: true,
    celda: rangoDePrecio,
  },
  {
    id: "existencia",
    titulo: "Disponible",
    soloPantallaAncha: true,
    derecha: true,
    celda: (p) => p.existenciaDisponible,
  },
  {
    id: "estado",
    titulo: "Estado",
    soloEscritorio: true,
    celda: (p) => <EstadoProducto activo={p.activo} />,
  },
  {
    id: "recientes",
    titulo: "Creado",
    ordenable: true,
    soloPantallaAncha: true,
    celda: (p) => formatearFecha(p.creadoEn).split(",")[0],
  },
  {
    id: "acciones",
    titulo: "Acciones",
    derecha: true,
    celda: (p) => (
      <div className="flex justify-end">
        <Link
          to={`/panel/productos/${p.idProducto}`}
          aria-label={`Editar ${p.nombre}`}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <Pencil />
        </Link>
        <EliminarProducto producto={p} />
      </div>
    ),
  },
]

export function Productos() {
  const { filtros, cambiar } = useFiltrosProductos()
  const productos = useProductosAdmin(filtros)
  const categorias = useCategoriasAdmin()
  const datos = datosVigentes(productos)

  const opciones = [
    { value: TODAS, label: "Todas las categorías" },
    ...(categorias.data ?? []).map((c) => ({
      value: String(c.idCategoria),
      label: c.nombre,
    })),
  ]

  const buscar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const q = String(new FormData(evento.currentTarget).get("q") ?? "").trim()
    cambiar({ q: q || undefined })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Productos</h1>
        <Link to="/panel/productos/nuevo" className={buttonVariants()}>
          <Plus data-icon="inline-start" />
          Nuevo producto
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <form role="search" onSubmit={buscar} className="relative sm:flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            key={filtros.q ?? ""}
            type="search"
            name="q"
            maxLength={100}
            defaultValue={filtros.q}
            aria-label="Buscar productos"
            placeholder="Buscar por nombre o SKU"
            className="pl-9"
          />
        </form>
        <Select
          items={opciones}
          value={filtros.categoria?.toString() ?? TODAS}
          onValueChange={(valor: string | null) => {
            if (!valor) return
            cambiar({
              categoria: valor === TODAS ? undefined : Number(valor),
            })
          }}
        >
          <SelectTrigger
            aria-label="Filtrar por categoría"
            className="w-full sm:w-56"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {opciones.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {productos.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={COLUMNAS}
          filas={datos?.items ?? []}
          idFila={(p) => p.idProducto}
          page={filtros.page}
          pageSize={PRODUCTOS_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={{ columna: filtros.sort, direccion: filtros.order }}
          alCambiarPagina={(page) => cambiar({ page })}
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as FiltrosProductos["sort"], order })
          }
          error={datos ? undefined : productos.error}
          reintentar={() => void productos.refetch()}
          tituloVacio="No hay productos con esos filtros"
        />
      )}
    </div>
  )
}
