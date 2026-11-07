import { useState } from "react"

import type { Direccion } from "@/api/direcciones"
import { mensajeDeError } from "@/api/errores"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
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
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

import { FormDireccion } from "./FormDireccion"
import { TextoDireccion } from "./TextoDireccion"
import { useDirecciones, useEliminarDireccion } from "./useDirecciones"

function EliminarDireccion({ direccion }: { direccion: Direccion }) {
  const eliminar = useEliminarDireccion()

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            aria-label={`Eliminar ${direccion.nombreRecibe}`}
            disabled={eliminar.isPending}
          />
        }
      >
        Eliminar
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar esta dirección?</AlertDialogTitle>
          <AlertDialogDescription>
            Dejará de aparecer en tu lista. Los pedidos que ya la usaron no
            cambian.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogCancel
            variant="default"
            onClick={() =>
              eliminar.mutate(direccion.idDireccion, {
                onError: (error) =>
                  toast.add({
                    title: "No se pudo eliminar la dirección",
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

type Edicion = "nueva" | number | null

export function Direcciones() {
  const direcciones = useDirecciones()
  const [edicion, setEdicion] = useState<Edicion>(null)
  const cerrar = () => setEdicion(null)
  const lista = direcciones.data

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-3xl font-bold">Mis direcciones</h1>
        {lista && lista.length > 0 && edicion === null && (
          <Button onClick={() => setEdicion("nueva")}>Agregar dirección</Button>
        )}
      </div>

      {direcciones.isPending && <Cargando />}
      {direcciones.isError && !lista && (
        <EstadoError
          error={direcciones.error}
          reintentar={() => void direcciones.refetch()}
        />
      )}

      {edicion === "nueva" && (
        <FormDireccion alGuardar={cerrar} alCancelar={cerrar} />
      )}

      {lista?.length === 0 && edicion === null && (
        <EstadoVacio
          titulo="Aún no tienes direcciones"
          descripcion="Agrega una para recibir tus pedidos."
          accion={
            <Button onClick={() => setEdicion("nueva")}>
              Agregar dirección
            </Button>
          }
        />
      )}

      {lista && lista.length > 0 && (
        <ul aria-label="Mis direcciones" className="flex flex-col gap-3">
          {lista.map((direccion) => (
            <li key={direccion.idDireccion} className="rounded-lg border p-4">
              {edicion === direccion.idDireccion ? (
                <FormDireccion
                  direccion={direccion}
                  alGuardar={cerrar}
                  alCancelar={cerrar}
                />
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <TextoDireccion direccion={direccion} />
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      aria-label={`Editar ${direccion.nombreRecibe}`}
                      onClick={() => setEdicion(direccion.idDireccion)}
                    >
                      Editar
                    </Button>
                    <EliminarDireccion direccion={direccion} />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
