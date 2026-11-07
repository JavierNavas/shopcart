import { Link } from "react-router"

import {
  ESTADOS_PEDIDO,
  type EstadoPedido,
  type PedidoEnLista,
} from "@/api/pedidos"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { InsigniaEstado } from "@/components/comunes/InsigniaEstado"
import { buttonVariants } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"
import { formatearFecha, formatearPrecio } from "@/lib/formato"

import { PEDIDOS_POR_PAGINA } from "./filtrosPedidos"
import { useFiltrosPedidos, usePedidos } from "./usePedidos"

const TODOS = "todos"

const OPCIONES = [
  { value: TODOS, label: "Todos los estados" },
  ...ESTADOS_PEDIDO.map((estado) => ({
    value: estado,
    label: ETIQUETAS_ESTADO[estado],
  })),
]

const COLUMNAS: Columna<PedidoEnLista>[] = [
  {
    id: "numero",
    titulo: "Pedido",
    celda: (pedido) => (
      <div className="flex flex-col">
        <Link
          to={`/mis-pedidos/${pedido.idPedido}`}
          className="font-medium text-(--azul) underline-offset-4 hover:underline"
        >
          {pedido.numeroPedido}
        </Link>
        <span className="text-xs text-muted-foreground sm:hidden">
          {formatearFecha(pedido.creadoEn)}
        </span>
      </div>
    ),
  },
  {
    id: "fecha",
    titulo: "Fecha",
    soloEscritorio: true,
    celda: (pedido) => formatearFecha(pedido.creadoEn),
  },
  {
    id: "estado",
    titulo: "Estado",
    celda: (pedido) => <InsigniaEstado estado={pedido.estado} />,
  },
  {
    id: "total",
    titulo: "Total",
    derecha: true,
    celda: (pedido) => formatearPrecio(pedido.total),
  },
]

export function MisPedidos() {
  const { filtros, cambiar } = useFiltrosPedidos()
  const pedidos = usePedidos(filtros)
  // Lo anterior sirve de relleno mientras carga, salvo que esté vacío o que la consulta nueva haya fallado.
  const rellenoInutil =
    pedidos.isPlaceholderData && (pedidos.isError || pedidos.data?.total === 0)
  const datos = rellenoInutil ? undefined : pedidos.data
  const sinPedidos = datos?.total === 0 && !filtros.estado

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Mis pedidos</h1>
        <Select
          items={OPCIONES}
          value={filtros.estado ?? TODOS}
          onValueChange={(valor: string | null) => {
            if (!valor) return
            cambiar({
              page: 1,
              ...(valor === TODOS ? {} : { estado: valor as EstadoPedido }),
            })
          }}
        >
          <SelectTrigger aria-label="Filtrar por estado" className="w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {OPCIONES.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {sinPedidos ? (
        <EstadoVacio
          titulo="Aún no tienes pedidos"
          descripcion="Cuando compres algo, aquí podrás seguir su estado."
          accion={
            <Link to="/productos" className={buttonVariants()}>
              Ver productos
            </Link>
          }
        />
      ) : pedidos.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={COLUMNAS}
          filas={datos?.items ?? []}
          idFila={(pedido) => pedido.idPedido}
          page={filtros.page}
          pageSize={PEDIDOS_POR_PAGINA}
          total={datos?.total ?? 0}
          alCambiarPagina={(page) => cambiar({ ...filtros, page })}
          error={datos ? undefined : pedidos.error}
          reintentar={() => void pedidos.refetch()}
          tituloVacio="No tienes pedidos en este estado"
        />
      )}
    </div>
  )
}
