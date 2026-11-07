import { Trash2 } from "lucide-react"

import type { ProductoAdminResumen } from "@/api/adminCatalogo"
import { mensajeDeError } from "@/api/errores"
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

import { useEliminarProducto } from "./useProductosAdmin"

export function EliminarProducto({
  producto,
}: {
  producto: ProductoAdminResumen
}) {
  const eliminar = useEliminarProducto()

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Eliminar ${producto.nombre}`}
          />
        }
      >
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar {producto.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Si tiene historial de inventario, carritos o ventas, se desactivará
            en lugar de borrarse: dejará de verse en la tienda y sus pedidos no
            cambian.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogCancel
            variant="default"
            onClick={() =>
              eliminar.mutate(producto.idProducto, {
                onSuccess: ({ accion }) =>
                  toast.add({
                    title:
                      accion === "ELIMINADO"
                        ? "Producto eliminado"
                        : "Producto desactivado",
                    description:
                      accion === "ELIMINADO"
                        ? undefined
                        : "Tiene historial: dejó de verse en la tienda y sus pedidos no cambian.",
                  }),
                onError: (error) =>
                  toast.add({
                    title: "No se pudo eliminar el producto",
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
