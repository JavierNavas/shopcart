import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"

import { codigoDeError, estadoDeError, mensajeDeError } from "@/api/errores"
import type {
  DatosMovimiento,
  ExistenciaVariante,
  TipoMovimiento,
} from "@/api/inventario"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import {
  esquemaAjuste,
  esquemaEntrada,
  type FormularioMovimiento,
} from "./esquemasInventario"
import type { useRegistrarMovimiento } from "./useInventario"

/** El movimiento no es idempotente: sin respuesta, repetirlo a ciegas podría duplicarlo. */
const RESPUESTA_PERDIDA =
  "No recibimos respuesta y el movimiento pudo haberse registrado. Revisa el kardex antes de repetirlo."

interface Props {
  tipo: TipoMovimiento
  variante: ExistenciaVariante
  registrar: ReturnType<typeof useRegistrarMovimiento>
  alGuardar: () => void
  alCancelar: () => void
}

export function FormMovimiento({
  tipo,
  variante,
  registrar,
  alGuardar,
  alCancelar,
}: Props) {
  const esEntrada = tipo === "entrada"
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormularioMovimiento, unknown, DatosMovimiento>({
    resolver: zodResolver(esEntrada ? esquemaEntrada : esquemaAjuste),
    defaultValues: { cantidad: "", motivo: "" },
  })

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(undefined)
    registrar.mutate(
      { tipo, idVariante: variante.idVariante, datos },
      {
        onSuccess: alGuardar,
        onError: (error) => {
          if (codigoDeError(error) === "EXISTENCIA_INSUFICIENTE") {
            setError("cantidad", { message: mensajeDeError(error) })
          } else if (estadoDeError(error) === undefined) {
            setErrorGeneral(RESPUESTA_PERDIDA)
          } else {
            setErrorGeneral(mensajeDeError(error))
          }
        },
      }
    )
  })

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <FieldGroup>
        {errorGeneral && (
          <Alert variant="destructive">
            <AlertDescription>{errorGeneral}</AlertDescription>
          </Alert>
        )}
        <Campo
          etiqueta="Cantidad"
          inputMode={esEntrada ? "numeric" : "text"}
          autoComplete="off"
          error={errors.cantidad}
          {...register("cantidad")}
        />
        <Campo
          etiqueta={esEntrada ? "Motivo (opcional)" : "Motivo"}
          autoComplete="off"
          error={errors.motivo}
          {...register("motivo")}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={registrar.isPending}
            onClick={alCancelar}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={registrar.isPending}>
            Guardar
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
