import { Link } from "react-router"

import type { PedidoEnLista } from "@/api/pedidos"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { FiltroEstadoPedido } from "@/components/comunes/FiltroEstadoPedido"
import { InsigniaEstado } from "@/components/comunes/InsigniaEstado"
import { buttonVariants } from "@/components/ui/button"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha, formatearPrecio } from "@/lib/formato"
import { soloOrden } from "@/lib/ordenUrl"

import { PEDIDOS_POR_PAGINA, type OrdenMisPedidos } from "./filtrosPedidos"
import { useFiltrosPedidos, usePedidos } from "./usePedidos"

const COLUMNAS: Columna<PedidoEnLista>[] = [
  {
    id: "numeroPedido",
    titulo: "Pedido",
    ordenable: true,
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
    id: "creadoEn",
    titulo: "Fecha",
    ordenable: true,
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
    ordenable: true,
    derecha: true,
    celda: (pedido) => formatearPrecio(pedido.total),
  },
]

export function MisPedidos() {
  const { filtros, cambiar } = useFiltrosPedidos()
  const pedidos = usePedidos(filtros)
  const datos = datosVigentes(pedidos)
  const sinPedidos = datos?.total === 0 && !filtros.estado

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Mis pedidos</h1>
        <FiltroEstadoPedido
          estado={filtros.estado}
          alCambiar={(estado) =>
            cambiar({
              ...soloOrden(filtros),
              page: 1,
              ...(estado ? { estado } : {}),
            })
          }
        />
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
          orden={{
            columna: filtros.sort ?? "creadoEn",
            direccion: filtros.order ?? "desc",
          }}
          alOrdenar={(columna, order) =>
            cambiar({
              ...filtros,
              sort: columna as OrdenMisPedidos,
              order,
              page: 1,
            })
          }
          alCambiarPagina={(page) => cambiar({ ...filtros, page })}
          error={datos ? undefined : pedidos.error}
          reintentar={() => void pedidos.refetch()}
          tituloVacio="No tienes pedidos en este estado"
        />
      )}
    </div>
  )
}
