import { Link, useLocation, useParams, useSearchParams } from "react-router"

import { codigoDeError } from "@/api/errores"
import type { MovimientoKardex } from "@/api/inventario"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { EnlaceVolver } from "@/components/comunes/EnlaceVolver"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { buttonVariants } from "@/components/ui/button"
import { entero, MAX_ID } from "@/features/tienda/filtros"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha } from "@/lib/formato"

import {
  formatearCantidad,
  leerPaginaKardex,
  MOVIMIENTOS_POR_PAGINA,
} from "./filtrosKardex"
import { useKardex, useVarianteDeKardex } from "./useInventario"

function referencia({ idPedido, idDevolucion }: MovimientoKardex) {
  if (idDevolucion !== null) return `Devolución #${idDevolucion}`
  return idPedido !== null ? `Pedido #${idPedido}` : null
}

const COLUMNAS: Columna<MovimientoKardex>[] = [
  {
    id: "movimiento",
    titulo: "Movimiento",
    celda: (m) => (
      <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere] whitespace-normal">
        {m.nombreTipo}
        <span className="text-xs text-muted-foreground">
          {formatearFecha(m.fecha)}
        </span>
        {referencia(m) && (
          <span className="text-xs text-muted-foreground">{referencia(m)}</span>
        )}
        <span className="flex flex-col gap-1 text-xs text-muted-foreground xl:hidden">
          {m.motivo && <span>{m.motivo}</span>}
          {m.usuario && <span>{m.usuario}</span>}
        </span>
      </div>
    ),
  },
  {
    id: "cantidad",
    titulo: "Cantidad",
    celda: (m) => formatearCantidad(m.cantidad),
  },
  {
    id: "anterior",
    titulo: "Antes",
    soloEscritorio: true,
    celda: (m) => m.existenciaAnterior,
  },
  {
    id: "resultante",
    titulo: "Después",
    celda: (m) => m.existenciaResultante,
  },
  {
    id: "motivo",
    titulo: "Motivo",
    soloPantallaAncha: true,
    celda: (m) => (
      <span className="[overflow-wrap:anywhere] whitespace-normal">
        {m.motivo}
      </span>
    ),
  },
  {
    id: "usuario",
    titulo: "Usuario",
    soloPantallaAncha: true,
    celda: (m) => (
      <span className="[overflow-wrap:anywhere] whitespace-normal">
        {m.usuario}
      </span>
    ),
  },
]

function Encabezado({ idVariante }: { idVariante: number }) {
  const variante = useVarianteDeKardex(idVariante)

  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-heading text-3xl font-bold">Kardex</h1>
      {variante && (
        <>
          <p className="[overflow-wrap:anywhere]">
            {variante.producto} · {variante.sku}
          </p>
          <p className="text-sm text-muted-foreground">
            Física {variante.existenciaFisica} · Reservada{" "}
            {variante.existenciaReservada} · Disponible{" "}
            {variante.existenciaDisponible}
          </p>
        </>
      )}
    </div>
  )
}

// Lo deja la lista al abrir el kardex; una recarga o un enlace directo no lo traen.
const filtrosDeRegreso = (estado: unknown) => {
  const filtros = (estado as { filtros?: unknown } | null)?.filtros
  return typeof filtros === "string" ? filtros : ""
}

export function Kardex() {
  const location = useLocation()
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const idVariante = entero(id, MAX_ID) ?? null
  const page = leerPaginaKardex(params)
  const kardex = useKardex(idVariante, page)
  const datos = datosVigentes(kardex)

  if (idVariante === null || codigoDeError(kardex.error) === "NO_ENCONTRADO") {
    return (
      <EstadoVacio
        titulo="Esta variante no existe"
        descripcion="Puede que el enlace esté incompleto."
        accion={
          <Link
            to="/panel/inventario"
            className={buttonVariants({ variant: "outline" })}
          >
            Volver a inventario
          </Link>
        }
      />
    )
  }

  const cambiarPagina = (pagina: number) => {
    const siguientes = new URLSearchParams(params)
    siguientes.set("page", String(pagina))
    setParams(siguientes, { state: location.state })
  }

  return (
    <div className="flex flex-col gap-4">
      <EnlaceVolver
        a={`/panel/inventario${filtrosDeRegreso(location.state)}`}
        texto="Inventario"
      />
      <Encabezado idVariante={idVariante} />

      {kardex.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={COLUMNAS}
          filas={datos?.items ?? []}
          idFila={(m) => m.idKardex}
          page={datos?.page ?? page}
          pageSize={datos?.pageSize ?? MOVIMIENTOS_POR_PAGINA}
          total={datos?.total ?? 0}
          alCambiarPagina={cambiarPagina}
          error={datos ? undefined : kardex.error}
          reintentar={() => void kardex.refetch()}
          tituloVacio="Esta variante no tiene movimientos"
        />
      )}
    </div>
  )
}
