import { Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"

import type { Cupon, EstadoCupon } from "@/api/cupones"
import { BuscadorTabla } from "@/components/comunes/BuscadorTabla"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { DialogoGuardando } from "@/components/comunes/DialogoGuardando"
import { FiltroActivo } from "@/components/comunes/FiltroActivo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearDia, formatearFecha, formatearPrecio } from "@/lib/formato"

import { avisarFallo } from "./avisos"
import { CUPONES_POR_PAGINA, type OrdenCupones } from "./filtrosCupones"
import { FormCupon } from "./FormCupon"
import {
  useCupones,
  useEliminarCupon,
  useFiltrosCupones,
  useGuardarCupon,
} from "./useCupones"

const ETIQUETAS_ESTADO: Record<EstadoCupon, string> = {
  VIGENTE: "Vigente",
  PROGRAMADO: "Programado",
  VENCIDO: "Vencido",
  AGOTADO: "Agotado",
  INACTIVO: "Inactivo",
}

const descuento = ({ tipo, valor }: Cupon) =>
  tipo === "PORCENTAJE" ? `${valor} %` : formatearPrecio(valor)

const usos = ({ usosActuales, limiteTotal }: Cupon) =>
  limiteTotal === null ? usosActuales : `${usosActuales} / ${limiteTotal}`

const EstadoDeCupon = ({ estado }: { estado: EstadoCupon }) => (
  <Badge variant={estado === "VIGENTE" ? "secondary" : "outline"}>
    {ETIQUETAS_ESTADO[estado]}
  </Badge>
)

type Dialogo = "formulario" | "eliminar"

export function Cupones() {
  const { filtros, cambiar } = useFiltrosCupones()
  const cupones = useCupones(filtros)
  const datos = datosVigentes(cupones)
  const guardar = useGuardarCupon()
  const eliminar = useEliminarCupon()
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState<Dialogo>()
  const [elegido, setElegido] = useState<Cupon>()
  const cerrar = () => setAbierto(undefined)

  const abrir = (dialogo: Dialogo, cupon?: Cupon) => {
    setElegido(cupon)
    setAbierto(dialogo)
  }

  const confirmarEliminar = () => {
    if (!elegido) return
    eliminar.mutate(elegido.idCupon, {
      onSuccess: (accion) =>
        toast.add({
          title:
            accion === "ELIMINADO"
              ? "Cupón eliminado"
              : "Ya se había usado: se desactivó y conserva su historial",
        }),
      onError: (error) => avisarFallo(error, "No se pudo eliminar"),
      onSettled: cerrar,
    })
  }

  const columnas: Columna<Cupon>[] = [
    {
      id: "codigo",
      titulo: "Código",
      ordenable: true,
      celda: (c) => (
        <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere] whitespace-normal">
          <span className="font-medium">{c.codigo}</span>
          {c.descripcion && (
            <span className="text-xs text-muted-foreground">
              {c.descripcion}
            </span>
          )}
          <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground xl:hidden">
            <span>Hasta {formatearDia(c.vigenteHasta)}</span>
            <span>Usos: {usos(c)}</span>
          </span>
          <span className="flex flex-wrap gap-1 sm:hidden">
            <Badge variant="outline">{descuento(c)}</Badge>
            <EstadoDeCupon estado={c.estado} />
          </span>
        </div>
      ),
    },
    {
      id: "descuento",
      titulo: "Descuento",
      soloEscritorio: true,
      celda: descuento,
    },
    {
      id: "aplica",
      titulo: "Aplica a",
      soloPantallaAncha: true,
      celda: (c) => c.nombreCategoria ?? "Toda la tienda",
    },
    {
      id: "vigenteHasta",
      titulo: "Vigencia",
      ordenable: true,
      soloPantallaAncha: true,
      celda: (c) => (
        <div className="flex flex-col text-xs">
          <span>{formatearFecha(c.vigenteDesde)}</span>
          <span>{formatearFecha(c.vigenteHasta)}</span>
        </div>
      ),
    },
    {
      id: "usosActuales",
      titulo: "Usos",
      ordenable: true,
      soloPantallaAncha: true,
      celda: usos,
    },
    {
      id: "estado",
      titulo: "Estado",
      soloEscritorio: true,
      celda: (c) => <EstadoDeCupon estado={c.estado} />,
    },
    {
      id: "acciones",
      titulo: "Acciones",
      derecha: true,
      celda: (c) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Editar ${c.codigo}`}
            onClick={() => abrir("formulario", c)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Eliminar ${c.codigo}`}
            onClick={() => abrir("eliminar", c)}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Cupones</h1>
        <Button onClick={() => abrir("formulario")}>
          <Plus data-icon="inline-start" />
          Nuevo cupón
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <BuscadorTabla
          etiqueta="Buscar cupones"
          placeholder="Buscar por código o descripción"
          valor={filtros.q}
          alBuscar={(q) => cambiar({ q })}
        />
        <FiltroActivo
          valor={filtros.activo}
          alCambiar={(activo) => cambiar({ activo })}
        />
      </div>

      {cupones.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={columnas}
          filas={datos?.items ?? []}
          idFila={(c) => c.idCupon}
          page={datos?.page ?? filtros.page}
          pageSize={datos?.pageSize ?? CUPONES_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={
            filtros.sort &&
            filtros.order && {
              columna: filtros.sort,
              direccion: filtros.order,
            }
          }
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as OrdenCupones, order })
          }
          alCambiarPagina={(page) => cambiar({ page })}
          error={datos ? undefined : cupones.error}
          reintentar={() => void cupones.refetch()}
          tituloVacio="No hay cupones con esos filtros"
        />
      )}

      <DialogoGuardando
        abierto={abierto === "formulario"}
        guardando={guardar.isPending}
        alCerrar={cerrar}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {elegido ? `Editar ${elegido.codigo}` : "Nuevo cupón"}
            </DialogTitle>
          </DialogHeader>
          <FormCupon
            key={
              elegido ? `${elegido.idCupon}-${elegido.versionEdicion}` : "nuevo"
            }
            cupon={elegido}
            guardar={guardar}
            alCargarReciente={() =>
              setElegido(
                datos?.items.find((c) => c.idCupon === elegido?.idCupon) ??
                  elegido
              )
            }
            alGuardar={() => {
              cerrar()
              toast.add({
                title: elegido ? "Cupón guardado" : "Cupón creado",
              })
            }}
            alCancelar={cerrar}
          />
        </DialogContent>
      </DialogoGuardando>

      <DialogoGuardando
        abierto={abierto === "eliminar"}
        guardando={eliminar.isPending}
        alCerrar={cerrar}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar {elegido?.codigo}?</DialogTitle>
            <DialogDescription>
              Si ya se usó en un pedido no se borra: se desactiva y conserva su
              historial.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={eliminar.isPending}
              onClick={cerrar}
            >
              Volver
            </Button>
            <Button
              variant="destructive"
              disabled={eliminar.isPending}
              onClick={confirmarEliminar}
            >
              Sí, eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </DialogoGuardando>
    </div>
  )
}
