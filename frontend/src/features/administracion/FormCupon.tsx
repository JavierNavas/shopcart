import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"

import { codigoDeError, mensajeDeError } from "@/api/errores"
import type { Cupon, DatosCupon } from "@/api/cupones"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import { CamposCupon } from "./CamposCupon"
import {
  cuponAFormulario,
  esquemaCupon,
  FORMULARIO_CUPON_VACIO,
  type FormularioCupon,
} from "./esquemaCupon"
import type { useGuardarCupon } from "./useCupones"

interface Props {
  cupon?: Cupon
  guardar: ReturnType<typeof useGuardarCupon>
  alGuardar: () => void
  alCancelar: () => void
}

export function FormCupon({ cupon, guardar, alGuardar, alCancelar }: Props) {
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const metodos = useForm<FormularioCupon, unknown, DatosCupon>({
    resolver: zodResolver(esquemaCupon),
    defaultValues: cupon ? cuponAFormulario(cupon) : FORMULARIO_CUPON_VACIO,
  })
  const {
    handleSubmit,
    setError,
    formState: { errors },
  } = metodos

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(undefined)
    guardar.mutate(
      { idCupon: cupon?.idCupon, datos },
      {
        onSuccess: alGuardar,
        onError: (error) => {
          if (codigoDeError(error) === "CUPON_DUPLICADO") {
            setError("codigo", { message: mensajeDeError(error) })
          } else {
            setErrorGeneral(mensajeDeError(error))
          }
        },
      }
    )
  })

  return (
    <FormProvider {...metodos}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => void enviar(e)}
        noValidate
      >
        {errorGeneral && (
          <Alert variant="destructive">
            <AlertDescription>{errorGeneral}</AlertDescription>
          </Alert>
        )}
        <CamposCupon cupon={cupon} errors={errors} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={guardar.isPending}
            onClick={alCancelar}
          >
            Volver
          </Button>
          <Button type="submit" disabled={guardar.isPending}>
            {cupon ? "Guardar" : "Crear cupón"}
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
