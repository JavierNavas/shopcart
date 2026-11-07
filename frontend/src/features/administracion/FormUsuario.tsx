import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm, type Path } from "react-hook-form"

import { codigoDeError, erroresDeCampo, mensajeDeError } from "@/api/errores"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { esquemaUsuario, type FormularioUsuario } from "./esquemaUsuario"
import { SelectorRol } from "./SelectorRol"
import type { useCrearUsuario } from "./useUsuarios"

interface Props {
  crear: ReturnType<typeof useCrearUsuario>
  alGuardar: () => void
  alCancelar: () => void
}

export function FormUsuario({ crear, alGuardar, alCancelar }: Props) {
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormularioUsuario>({
    resolver: zodResolver(esquemaUsuario),
    defaultValues: {
      nombres: "",
      apellidos: "",
      correo: "",
      contrasena: "",
      rol: "OPERADOR",
    },
  })

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(undefined)
    crear.mutate(datos, {
      onSuccess: alGuardar,
      onError: (error) => {
        if (codigoDeError(error) === "CORREO_EN_USO") {
          setError("correo", { message: mensajeDeError(error) })
          return
        }
        const campos = Object.entries(erroresDeCampo(error))
        if (campos.length === 0) setErrorGeneral(mensajeDeError(error))
        for (const [campo, message] of campos) {
          setError(campo as Path<FormularioUsuario>, { message })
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
          etiqueta="Nombres"
          autoComplete="off"
          error={errors.nombres}
          {...register("nombres")}
        />
        <Campo
          etiqueta="Apellidos"
          autoComplete="off"
          error={errors.apellidos}
          {...register("apellidos")}
        />
        <Campo
          etiqueta="Correo"
          type="email"
          autoComplete="off"
          error={errors.correo}
          {...register("correo")}
        />
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="new-password"
          error={errors.contrasena}
          {...register("contrasena")}
        />
        <Controller
          control={control}
          name="rol"
          render={({ field }) => (
            <SelectorRol valor={field.value} alCambiar={field.onChange} />
          )}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={crear.isPending}
            onClick={alCancelar}
          >
            Volver
          </Button>
          <Button type="submit" disabled={crear.isPending}>
            Crear usuario
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
