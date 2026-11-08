import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm, type Path } from "react-hook-form"

import type { DatosDireccion, Direccion } from "@/api/direcciones"
import { erroresDeCampo, mensajeDeError } from "@/api/errores"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { esquemaDireccion, type FormularioDireccion } from "./esquemas"
import { useGuardarDireccion } from "./useDirecciones"

const valoresDe = (direccion?: Direccion): FormularioDireccion => ({
  nombreRecibe: direccion?.nombreRecibe ?? "",
  telefono: direccion?.telefono ?? "",
  linea1: direccion?.linea1 ?? "",
  linea2: direccion?.linea2 ?? "",
  zona: direccion?.zona?.toString() ?? "",
  municipio: direccion?.municipio ?? "",
  departamento: direccion?.departamento ?? "",
  referencias: direccion?.referencias ?? "",
})

interface Props {
  direccion?: Direccion
  alGuardar: (direccion: Direccion) => void
  alCancelar?: () => void
}

export function FormDireccion({ direccion, alGuardar, alCancelar }: Props) {
  const guardar = useGuardarDireccion(direccion?.idDireccion)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormularioDireccion, unknown, DatosDireccion>({
    resolver: zodResolver(esquemaDireccion),
    defaultValues: valoresDe(direccion),
  })

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(undefined)
    guardar.mutate(datos, {
      onSuccess: alGuardar,
      onError: (error) => {
        const campos = Object.entries(erroresDeCampo(error))
        if (campos.length === 0) setErrorGeneral(mensajeDeError(error))
        for (const [campo, message] of campos) {
          setError(campo as Path<FormularioDireccion>, { message })
        }
      },
    })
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
          etiqueta="Nombre de quien recibe"
          autoComplete="name"
          error={errors.nombreRecibe}
          {...register("nombreRecibe")}
        />
        <Campo
          etiqueta="Teléfono"
          type="tel"
          autoComplete="tel"
          error={errors.telefono}
          {...register("telefono")}
        />
        <Campo
          etiqueta="Calle y número"
          autoComplete="address-line1"
          error={errors.linea1}
          {...register("linea1")}
        />
        <Campo
          etiqueta="Edificio o apartamento (opcional)"
          autoComplete="address-line2"
          error={errors.linea2}
          {...register("linea2")}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo
            etiqueta="Zona (opcional)"
            inputMode="numeric"
            error={errors.zona}
            {...register("zona")}
          />
          <Campo
            etiqueta="Municipio"
            error={errors.municipio}
            {...register("municipio")}
          />
          <Campo
            etiqueta="Departamento"
            error={errors.departamento}
            {...register("departamento")}
          />
        </div>
        <Campo
          etiqueta="Referencias (opcional)"
          error={errors.referencias}
          {...register("referencias")}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={guardar.isPending}>
            Guardar dirección
          </Button>
          {alCancelar && (
            <Button type="button" variant="ghost" onClick={alCancelar}>
              Cancelar
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  )
}
