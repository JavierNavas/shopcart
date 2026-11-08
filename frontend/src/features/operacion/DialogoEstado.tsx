import { useState, type FormEvent } from "react"

import type { EstadoPedido } from "@/api/pedidos"
import { Campo } from "@/components/comunes/Campo"
import { DialogoGuardando } from "@/components/comunes/DialogoGuardando"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ETIQUETAS_ESTADO } from "@/lib/estadosPedido"

interface Props {
  numeroPedido: string
  /** Estado al que se va a pasar; se conserva durante la animación de salida. */
  destino: EstadoPedido
  abierto: boolean
  ocupado: boolean
  alCerrar: () => void
  alConfirmar: (comentario?: string) => void
}

export function DialogoEstado({
  numeroPedido,
  destino,
  abierto,
  ocupado,
  alCerrar,
  alConfirmar,
}: Props) {
  const cancelando = destino === "Cancelado"
  const [comentario, setComentario] = useState("")

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    alConfirmar(comentario.trim() || undefined)
  }

  return (
    <DialogoGuardando
      abierto={abierto}
      guardando={ocupado}
      alCerrar={alCerrar}
      onOpenChangeComplete={(sigueAbierto) => {
        if (!sigueAbierto) setComentario("")
      }}
    >
      <DialogContent>
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {cancelando
                ? `¿Cancelar ${numeroPedido}?`
                : `¿Pasar ${numeroPedido} a ${ETIQUETAS_ESTADO[destino]}?`}
            </DialogTitle>
            <DialogDescription>
              {cancelando
                ? "Las unidades vuelven al inventario y el cupón queda libre. No se puede deshacer."
                : "No se puede deshacer."}{" "}
              El cliente verá este comentario y tu nombre en su pedido.
            </DialogDescription>
          </DialogHeader>
          <Campo
            etiqueta="Comentario (opcional)"
            autoComplete="off"
            maxLength={250}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={ocupado}
              onClick={alCerrar}
            >
              Volver
            </Button>
            <Button type="submit" disabled={ocupado}>
              {cancelando ? "Sí, cancelar" : "Confirmar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </DialogoGuardando>
  )
}
