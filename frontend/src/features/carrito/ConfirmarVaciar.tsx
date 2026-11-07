import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

import { useCarritoOcupado, useVaciarCarrito } from "./useCarrito"

export function ConfirmarVaciar() {
  const [abierto, setAbierto] = useState(false)
  const vaciar = useVaciarCarrito()
  const ocupado = useCarritoOcupado()

  return (
    <AlertDialog open={abierto} onOpenChange={setAbierto}>
      <AlertDialogTrigger
        render={<Button variant="ghost" disabled={ocupado} />}
      >
        Vaciar carrito
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Vaciar el carrito?</AlertDialogTitle>
          <AlertDialogDescription>
            Se quitarán todos los productos. Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setAbierto(false)
              vaciar.mutate()
            }}
          >
            Sí, vaciar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
