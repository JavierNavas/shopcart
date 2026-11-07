import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { FormProvider, useForm, type Path } from "react-hook-form"

import { codigoDeError, erroresDeCampo, mensajeDeError } from "@/api/errores"
import type { Cupon, DatosCupon } from "@/api/cupones"
import {
  AvisoGuardado,
  esEdicionDesactualizada,
} from "@/components/comunes/AvisoGuardado"
import { Button } from "@/components/ui/button"

import { CamposCupon } from "./CamposCupon"
import {
  conservarVigencia,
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
  alCargarReciente: () => void
}

export function FormCupon({
  cupon,
  guardar,
  alGuardar,
  alCancelar,
  alCargarReciente,
}: Props) {
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const [desactualizado, setDesactualizado] = useState(false)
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
      {
        cupon,
        datos: cupon ? conservarVigencia(datos, cupon) : datos,
      },
      {
        onSuccess: alGuardar,
        onError: (error) => {
          if (codigoDeError(error) === "CUPON_DUPLICADO") {
            setError("codigo", { message: mensajeDeError(error) })
            return
          }
          const campos = Object.entries(erroresDeCampo(error))
          if (campos.length === 0) setErrorGeneral(mensajeDeError(error))
          setDesactualizado(esEdicionDesactualizada(error))
          for (const [campo, message] of campos) {
            setError(campo as Path<FormularioCupon>, { message })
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
        <AvisoGuardado
          mensaje={errorGeneral}
          desactualizado={desactualizado}
          alCargarReciente={alCargarReciente}
        />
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
