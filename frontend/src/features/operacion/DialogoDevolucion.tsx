import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"

import type { DatosDevolucion, LineaPedido } from "@/api/pedidos"
import { Campo } from "@/components/comunes/Campo"
import { DialogoGuardando } from "@/components/comunes/DialogoGuardando"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldError, FieldGroup } from "@/components/ui/field"

import {
  esquemaDevolucion,
  lineasDevolvibles,
  restanteDe,
  type FormularioDevolucion,
} from "./esquemaDevolucion"

interface Form {
  lineas: LineaPedido[]
  ocupado: boolean
  alCerrar: () => void
  alGuardar: (datos: DatosDevolucion) => void
}

function FormDevolucion({ lineas, ocupado, alCerrar, alGuardar }: Form) {
  // Fijas al abrir: las cantidades van por posición y una recarga no debe moverlas.
  const [devolvibles] = useState(() => lineasDevolvibles(lineas))
  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<FormularioDevolucion, unknown, DatosDevolucion>({
    resolver: zodResolver(esquemaDevolucion(devolvibles)),
    defaultValues: { motivo: "", cantidades: devolvibles.map(() => "") },
  })

  const sinUnidades =
    errors.cantidades?.message ?? errors.cantidades?.root?.message

  const devolverTodo = () => {
    devolvibles.forEach((linea, indice) =>
      setValue(`cantidades.${indice}`, String(restanteDe(linea)))
    )
    clearErrors("cantidades")
  }

  return (
    <form onSubmit={(e) => void handleSubmit(alGuardar)(e)} noValidate>
      <FieldGroup>
        {devolvibles.map((linea, indice) => (
          <Campo
            key={linea.idPedidoDetalle}
            etiqueta={`Unidades de ${linea.nombreProducto} · ${linea.descripcionVariante} (máx. ${restanteDe(linea)})`}
            inputMode="numeric"
            autoComplete="off"
            error={errors.cantidades?.[indice]}
            {...register(`cantidades.${indice}`, {
              // El aviso «al menos una unidad» depende de todas las líneas.
              deps: ["cantidades"],
            })}
          />
        ))}
        {sinUnidades && <FieldError>{sinUnidades}</FieldError>}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={devolverTodo}
        >
          Devolver todo
        </Button>
        <Campo
          etiqueta="Motivo"
          autoComplete="off"
          error={errors.motivo}
          {...register("motivo")}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={ocupado}
            onClick={alCerrar}
          >
            Volver
          </Button>
          <Button type="submit" disabled={ocupado}>
            Guardar devolución
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}

interface Props extends Form {
  numeroPedido: string
  abierto: boolean
}

export function DialogoDevolucion({ numeroPedido, abierto, ...form }: Props) {
  return (
    <DialogoGuardando
      abierto={abierto}
      guardando={form.ocupado}
      alCerrar={form.alCerrar}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Devolución de {numeroPedido}</DialogTitle>
          <DialogDescription>
            Las unidades vuelven al inventario. El sistema calcula el reintegro
            de cada línea; el envío no se reintegra. El cliente verá el motivo.
          </DialogDescription>
        </DialogHeader>
        <FormDevolucion {...form} />
      </DialogContent>
    </DialogoGuardando>
  )
}
