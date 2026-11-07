import type { ComponentProps } from "react"

import { Dialog } from "@/components/ui/dialog"

interface Props extends Omit<
  ComponentProps<typeof Dialog>,
  "open" | "onOpenChange"
> {
  abierto: boolean
  /**
   * Debe venir de una mutación del componente que abre el diálogo, no de `useIsMutating`:
   * ese no llegó a tiempo al pulsar Esc en inventario.
   */
  guardando: boolean
  alCerrar: () => void
}

/** Diálogo que no se puede cerrar con Esc ni con la X a mitad de un guardado. */
export function DialogoGuardando({
  abierto,
  guardando,
  alCerrar,
  ...resto
}: Props) {
  return (
    <Dialog
      open={abierto}
      onOpenChange={(siguiente, detalles) => {
        if (guardando) detalles.cancel()
        else if (!siguiente) alCerrar()
      }}
      {...resto}
    />
  )
}
