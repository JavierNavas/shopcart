import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"

import type { DatosVariante, VarianteAdmin } from "@/api/adminCatalogo"
import { codigoDeError, mensajeDeError } from "@/api/errores"
import {
  AvisoGuardado,
  esEdicionDesactualizada,
} from "@/components/comunes/AvisoGuardado"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { CamposDeVariante, VARIANTE_VACIA } from "./CamposVariantes"
import {
  esquemaPrecioVariante,
  esquemaVarianteNueva,
  type FormularioPrecioVariante,
  type FormularioVarianteNueva,
} from "./esquemasProducto"
import {
  useAgregarVariante,
  useCambiarPrecioVariante,
} from "./useProductosAdmin"

interface Acciones {
  alGuardar: () => void
  alCancelar: () => void
}

interface BotonesProps {
  ocupado: boolean
  alCancelar: () => void
}

const Botones = ({ ocupado, alCancelar }: BotonesProps) => (
  <div className="flex flex-wrap justify-end gap-2">
    <Button type="button" variant="ghost" onClick={alCancelar}>
      Cancelar
    </Button>
    <Button type="submit" disabled={ocupado}>
      Guardar
    </Button>
  </div>
)

const ErrorGeneral = ({ mensaje }: { mensaje?: string }) =>
  mensaje && (
    <Alert variant="destructive">
      <AlertDescription>{mensaje}</AlertDescription>
    </Alert>
  )

interface PrecioProps extends Acciones {
  variante: VarianteAdmin
  alCargarReciente: () => void
}

export function FormPrecioVariante({
  variante,
  alGuardar,
  alCancelar,
  alCargarReciente,
}: PrecioProps) {
  const actualizar = useCambiarPrecioVariante()
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const [desactualizado, setDesactualizado] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormularioPrecioVariante, unknown, { precio: number }>({
    resolver: zodResolver(esquemaPrecioVariante),
    defaultValues: { precio: variante.precio.toFixed(2) },
  })

  const enviar = handleSubmit(({ precio }) => {
    setErrorGeneral(undefined)
    actualizar.mutate(
      { variante, precio },
      {
        onSuccess: alGuardar,
        onError: (error) => {
          setErrorGeneral(mensajeDeError(error))
          setDesactualizado(esEdicionDesactualizada(error))
        },
      }
    )
  })

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <FieldGroup>
        <AvisoGuardado
          mensaje={errorGeneral}
          desactualizado={desactualizado}
          alCargarReciente={alCargarReciente}
        />
        <Campo
          etiqueta="Precio"
          inputMode="decimal"
          error={errors.precio}
          {...register("precio")}
        />
        <Botones ocupado={actualizar.isPending} alCancelar={alCancelar} />
      </FieldGroup>
    </form>
  )
}

interface NuevaProps extends Acciones {
  idProducto: number
}

export function FormVarianteNueva({
  idProducto,
  alGuardar,
  alCancelar,
}: NuevaProps) {
  const agregar = useAgregarVariante(idProducto)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const formulario = useForm<FormularioVarianteNueva, unknown, DatosVariante>({
    resolver: zodResolver(esquemaVarianteNueva),
    defaultValues: { variantes: [VARIANTE_VACIA] },
  })

  const enviar = formulario.handleSubmit((datos) => {
    setErrorGeneral(undefined)
    agregar.mutate(datos, {
      onSuccess: alGuardar,
      onError: (error) => {
        if (codigoDeError(error) === "SKU_DUPLICADO") {
          formulario.setError("variantes.0.sku", {
            message: mensajeDeError(error),
          })
        } else {
          setErrorGeneral(mensajeDeError(error))
        }
      },
    })
  })

  return (
    <FormProvider {...formulario}>
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <FieldGroup>
          <ErrorGeneral mensaje={errorGeneral} />
          <CamposDeVariante indice={0} />
          <Botones ocupado={agregar.isPending} alCancelar={alCancelar} />
        </FieldGroup>
      </form>
    </FormProvider>
  )
}
