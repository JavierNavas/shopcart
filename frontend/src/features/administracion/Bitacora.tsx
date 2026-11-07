import { Eye } from "lucide-react"
import { useState } from "react"

import {
  ACCIONES_BITACORA,
  MODULOS_BITACORA,
  type AccionBitacora,
  type ModuloBitacora,
  type RegistroBitacora,
} from "@/api/bitacora"
import { CampoFecha } from "@/components/comunes/CampoFecha"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { FiltroOpciones } from "@/components/comunes/FiltroOpciones"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha } from "@/lib/formato"

import { type OrdenBitacora, REGISTROS_POR_PAGINA } from "./filtrosBitacora"
import { useBitacora, useFiltrosBitacora } from "./useBitacora"

const NOMBRE_MODULO: Record<ModuloBitacora, string> = {
  Usuarios: "Usuarios",
  Catalogo: "Catálogo",
  Inventario: "Inventario",
  Cupones: "Cupones",
  Pedidos: "Pedidos",
}

const NOMBRE_ACCION: Record<AccionBitacora, string> = {
  CREAR: "Crear",
  MODIFICAR: "Modificar",
  DESACTIVAR: "Desactivar",
  REACTIVAR: "Reactivar",
  CAMBIAR_ESTADO: "Cambiar estado",
  ELIMINAR: "Eliminar",
}

const OPCIONES_MODULO = MODULOS_BITACORA.map((value) => ({
  value,
  label: NOMBRE_MODULO[value],
}))

const OPCIONES_ACCION = ACCIONES_BITACORA.map((value) => ({
  value,
  label: NOMBRE_ACCION[value],
}))

const quien = ({ usuario }: RegistroBitacora) => usuario?.nombre ?? "Sistema"

function Valor({ titulo, valor }: { titulo: string; valor: unknown }) {
  return (
    <section className="flex min-w-0 flex-col gap-1">
      <h3 className="font-medium">{titulo}</h3>
      <pre className="max-h-64 overflow-y-auto rounded-md bg-muted p-3 text-xs [overflow-wrap:anywhere] whitespace-pre-wrap">
        {valor === null ? "Sin datos" : JSON.stringify(valor, null, 2)}
      </pre>
    </section>
  )
}

export function Bitacora() {
  const { filtros, cambiar, limpiar } = useFiltrosBitacora()
  const bitacora = useBitacora(filtros)
  const datos = datosVigentes(bitacora)
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState(false)
  const [viendo, setViendo] = useState<RegistroBitacora>()
  const hayFiltros = Object.keys(filtros).some((clave) => clave !== "page")

  const columnas: Columna<RegistroBitacora>[] = [
    {
      id: "modulo",
      titulo: "Cambio",
      ordenable: true,
      celda: (r) => (
        <div className="flex flex-col gap-1 [overflow-wrap:anywhere] whitespace-normal">
          <span>
            {NOMBRE_MODULO[r.modulo]} · {r.entidad} #{r.idEntidad}
          </span>
          <span className="text-xs text-muted-foreground xl:hidden">
            {formatearFecha(r.fecha)} · {quien(r)}
          </span>
        </div>
      ),
    },
    {
      id: "accion",
      titulo: "Acción",
      ordenable: true,
      celda: (r) => NOMBRE_ACCION[r.accion],
    },
    {
      id: "usuario",
      titulo: "Usuario",
      soloPantallaAncha: true,
      celda: (r) => (
        <span className="[overflow-wrap:anywhere] whitespace-normal">
          {quien(r)}
        </span>
      ),
    },
    {
      id: "fecha",
      titulo: "Fecha",
      ordenable: true,
      soloPantallaAncha: true,
      celda: (r) => formatearFecha(r.fecha),
    },
    {
      id: "detalle",
      titulo: "Detalle",
      derecha: true,
      celda: (r) => (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Ver cambios de ${r.entidad} #${r.idEntidad}`}
          onClick={() => {
            setViendo(r)
            setAbierto(true)
          }}
        >
          <Eye />
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-3xl font-bold">Bitácora</h1>

      <div className="flex flex-wrap items-end gap-3">
        <FiltroOpciones
          etiqueta="Filtrar por módulo"
          todos="Todos los módulos"
          opciones={OPCIONES_MODULO}
          valor={filtros.modulo}
          alCambiar={(modulo) => cambiar({ modulo })}
        />
        <FiltroOpciones
          etiqueta="Filtrar por acción"
          todos="Todas las acciones"
          opciones={OPCIONES_ACCION}
          valor={filtros.accion}
          alCambiar={(accion) => cambiar({ accion })}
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
        {hayFiltros && (
          <Button variant="ghost" onClick={limpiar}>
            Limpiar filtros
          </Button>
        )}
      </div>

      {bitacora.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={columnas}
          filas={datos?.items ?? []}
          idFila={(r) => r.idBitacora}
          page={datos?.page ?? filtros.page}
          pageSize={datos?.pageSize ?? REGISTROS_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={{
            columna: filtros.sort ?? "fecha",
            direccion: filtros.order ?? "desc",
          }}
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as OrdenBitacora, order })
          }
          alCambiarPagina={(page) => cambiar({ page })}
          error={datos ? undefined : bitacora.error}
          reintentar={() => void bitacora.refetch()}
          tituloVacio="No hay movimientos con esos filtros"
        />
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {viendo && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {viendo.entidad} #{viendo.idEntidad}
                </DialogTitle>
                <DialogDescription>
                  {NOMBRE_ACCION[viendo.accion]} ·{" "}
                  {formatearFecha(viendo.fecha)} · {quien(viendo)}
                </DialogDescription>
              </DialogHeader>
              <Valor titulo="Antes" valor={viendo.valorAnterior} />
              <Valor titulo="Después" valor={viendo.valorNuevo} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
