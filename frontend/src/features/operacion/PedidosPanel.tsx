import { X } from "lucide-react"
import { Link, useLocation } from "react-router"

import type { PedidoEnLista } from "@/api/pedidos"
import { CampoFecha } from "@/components/comunes/CampoFecha"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { FiltroEstadoPedido } from "@/components/comunes/FiltroEstadoPedido"
import { InsigniaEstado } from "@/components/comunes/InsigniaEstado"
import { Button } from "@/components/ui/button"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha, formatearPrecio } from "@/lib/formato"
import { ordenMostrado } from "@/lib/ordenUrl"

import {
  escribirFiltrosOperacion,
  hayFiltros,
  ORDEN_INICIAL_PEDIDOS,
  PEDIDOS_POR_PAGINA,
  type OrdenPedidos,
} from "./filtrosOperacion"
import { useFiltrosOperacion, usePedidosPanel } from "./useOperacion"

export function PedidosPanel() {
  const { search } = useLocation()
  const { filtros, cambiar, limpiar } = useFiltrosOperacion()
  const pedidos = usePedidosPanel(filtros)
  const datos = datosVigentes(pedidos)
  // Se busca por id: con datos de relleno, la primera fila aún es de la consulta anterior.
  const nombreCliente = datos?.items.find(
    ({ cliente }) => cliente.idUsuario === filtros.idCliente
  )?.cliente.nombre

  const enlaceCliente = ({ cliente }: PedidoEnLista) => (
    <Link
      to={{
        search: escribirFiltrosOperacion({
          ...filtros,
          idCliente: cliente.idUsuario,
          page: 1,
        }).toString(),
      }}
      aria-label={`Ver pedidos de ${cliente.nombre}`}
      className="[overflow-wrap:anywhere] whitespace-normal text-(--azul) underline-offset-4 hover:underline"
    >
      {cliente.nombre}
    </Link>
  )

  const columnas: Columna<PedidoEnLista>[] = [
    {
      id: "numeroPedido",
      titulo: "Pedido",
      ordenable: true,
      celda: (pedido) => (
        <div className="flex flex-col items-start gap-1">
          <Link
            to={`/panel/pedidos/${pedido.idPedido}`}
            state={{ filtros: search }}
            className="font-medium text-(--azul) underline-offset-4 hover:underline"
          >
            {pedido.numeroPedido}
          </Link>
          <span className="text-xs text-muted-foreground xl:hidden">
            {formatearFecha(pedido.creadoEn)}
          </span>
          <span className="text-xs xl:hidden">{enlaceCliente(pedido)}</span>
        </div>
      ),
    },
    {
      id: "cliente",
      titulo: "Cliente",
      soloPantallaAncha: true,
      celda: enlaceCliente,
    },
    {
      id: "creadoEn",
      titulo: "Fecha",
      ordenable: true,
      soloPantallaAncha: true,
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

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-3xl font-bold">Pedidos</h1>

      <div className="flex flex-wrap items-end gap-3">
        <FiltroEstadoPedido
          estado={filtros.estado}
          alCambiar={(estado) => cambiar({ estado })}
        />
        <div className="flex gap-3">
          <CampoFecha
            etiqueta="Desde"
            valor={filtros.desde}
            maximo={filtros.hasta}
            alCambiar={(desde) => cambiar({ desde })}
          />
          <CampoFecha
            etiqueta="Hasta"
            valor={filtros.hasta}
            minimo={filtros.desde}
            alCambiar={(hasta) => cambiar({ hasta })}
          />
        </div>
        {hayFiltros(filtros) && (
          <Button variant="ghost" onClick={limpiar}>
            Limpiar filtros
          </Button>
        )}
      </div>

      {filtros.idCliente && (
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <span className="[overflow-wrap:anywhere]">
            Cliente: {nombreCliente ?? `#${filtros.idCliente}`}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Quitar cliente"
            onClick={() => cambiar({ idCliente: undefined })}
          >
            <X />
          </Button>
        </div>
      )}

      {pedidos.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={columnas}
          filas={datos?.items ?? []}
          idFila={(pedido) => pedido.idPedido}
          page={datos?.page ?? filtros.page}
          pageSize={datos?.pageSize ?? PEDIDOS_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={ordenMostrado(filtros, ORDEN_INICIAL_PEDIDOS)}
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as OrdenPedidos, order })
          }
          alCambiarPagina={(page) => cambiar({ page })}
          error={datos ? undefined : pedidos.error}
          reintentar={() => void pedidos.refetch()}
          tituloVacio="No hay pedidos con esos filtros"
        />
      )}
    </div>
  )
}
