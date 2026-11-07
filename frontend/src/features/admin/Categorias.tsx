import { Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react"
import { useState } from "react"

import type { CategoriaAdmin } from "@/api/adminCatalogo"
import { mensajeDeError } from "@/api/errores"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"

import { FormCategoria } from "./FormCategoria"
import {
  useCambiarEstadoCategoria,
  useCategoriasAdmin,
  useEliminarCategoria,
} from "./useCategoriasAdmin"

function EliminarCategoria({ categoria }: { categoria: CategoriaAdmin }) {
  const eliminar = useEliminarCategoria()

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Eliminar ${categoria.nombre}`}
          />
        }
      >
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar {categoria.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta acción no se puede deshacer. Si tiene productos o cupones, no
            se podrá eliminar: en ese caso, desactívala.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogCancel
            variant="default"
            onClick={() =>
              eliminar.mutate(categoria.idCategoria, {
                onError: (error) =>
                  toast.add({
                    title: "No se pudo eliminar la categoría",
                    description: mensajeDeError(error),
                    type: "error",
                  }),
              })
            }
          >
            Sí, eliminar
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface AccionesProps {
  categoria: CategoriaAdmin
  alEditar: (categoria: CategoriaAdmin) => void
}

function Acciones({ categoria, alEditar }: AccionesProps) {
  const cambiarEstado = useCambiarEstadoCategoria()
  const { nombre, activa } = categoria

  return (
    <div className="flex justify-end">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Editar ${nombre}`}
        onClick={() => alEditar(categoria)}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${activa ? "Desactivar" : "Activar"} ${nombre}`}
        disabled={cambiarEstado.isPending}
        onClick={() =>
          cambiarEstado.mutate(categoria, {
            onError: (error) =>
              toast.add({
                title: "No se pudo cambiar el estado",
                description: mensajeDeError(error),
                type: "error",
              }),
          })
        }
      >
        {activa ? <PowerOff /> : <Power />}
      </Button>
      <EliminarCategoria categoria={categoria} />
    </div>
  )
}

const EstadoCategoria = ({ activa }: { activa: boolean }) => (
  <Badge variant={activa ? "secondary" : "outline"}>
    {activa ? "Activa" : "Inactiva"}
  </Badge>
)

export function Categorias() {
  const categorias = useCategoriasAdmin()
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState(false)
  const [editando, setEditando] = useState<CategoriaAdmin>()
  const filas = categorias.data ?? []
  const abrir = (categoria?: CategoriaAdmin) => {
    setEditando(categoria)
    setAbierto(true)
  }

  const columnas: Columna<CategoriaAdmin>[] = [
    {
      id: "nombre",
      titulo: "Nombre",
      celda: (c) => (
        <div className="flex flex-col items-start gap-1 whitespace-normal">
          {c.nombre}
          {c.descripcion && (
            <span className="text-xs text-muted-foreground xl:hidden">
              {c.descripcion}
            </span>
          )}
          <span className="sm:hidden">
            <EstadoCategoria activa={c.activa} />
          </span>
        </div>
      ),
    },
    {
      id: "descripcion",
      titulo: "Descripción",
      soloPantallaAncha: true,
      celda: (c) => c.descripcion,
    },
    {
      id: "productos",
      titulo: "Productos",
      soloEscritorio: true,
      celda: (c) => (
        <span
          data-testid={c.cantidadProductos > 0 ? "con-productos" : undefined}
        >
          {c.cantidadProductos}
        </span>
      ),
    },
    {
      id: "estado",
      titulo: "Estado",
      soloEscritorio: true,
      celda: (c) => <EstadoCategoria activa={c.activa} />,
    },
    {
      id: "acciones",
      titulo: "Acciones",
      derecha: true,
      celda: (c) => <Acciones categoria={c} alEditar={abrir} />,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Categorías</h1>
        <Button onClick={() => abrir()}>
          <Plus data-icon="inline-start" />
          Nueva categoría
        </Button>
      </div>

      <DataTable
        columnas={columnas}
        filas={filas}
        idFila={(c) => c.idCategoria}
        page={1}
        pageSize={Math.max(filas.length, 1)}
        total={filas.length}
        alCambiarPagina={() => {}}
        cargando={categorias.isFetching}
        error={categorias.data ? undefined : categorias.error}
        reintentar={() => void categorias.refetch()}
        tituloVacio="Aún no hay categorías"
      />

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editando ? "Editar categoría" : "Nueva categoría"}
            </DialogTitle>
          </DialogHeader>
          <FormCategoria
            key={
              editando
                ? `${editando.idCategoria}-${editando.versionEdicion}`
                : "nueva"
            }
            categoria={editando}
            alGuardar={() => setAbierto(false)}
            alCancelar={() => setAbierto(false)}
            alCargarReciente={() =>
              setEditando(
                filas.find((c) => c.idCategoria === editando?.idCategoria) ??
                  editando
              )
            }
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
