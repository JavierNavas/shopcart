import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { Link, useLocation } from "react-router"

import { erroresDeCampo, mensajeDeError } from "@/api/errores"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import {
  esquemaRegistro,
  type DatosRegistroForm,
} from "@/features/sesion/esquemas"
import { useRegistro } from "@/features/sesion/useRegistro"

export function Registro() {
  const ubicacion = useLocation()
  const desde = (ubicacion.state as { desde?: string } | null)?.desde
  const registrar = useRegistro(desde)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DatosRegistroForm>({ resolver: zodResolver(esquemaRegistro) })

  const enviar = handleSubmit(async (datos) => {
    setErrorGeneral(undefined)
    try {
      await registrar(datos)
    } catch (error) {
      const porCampo = Object.entries(erroresDeCampo(error))
      if (porCampo.length === 0) setErrorGeneral(mensajeDeError(error))
      for (const [campo, message] of porCampo) {
        setError(campo as keyof DatosRegistroForm, { message })
      }
    }
  })

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="mb-6 font-heading text-3xl font-bold">Crear cuenta</h1>
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <FieldGroup>
          {errorGeneral && (
            <Alert variant="destructive">
              <AlertDescription>{errorGeneral}</AlertDescription>
            </Alert>
          )}
          <Campo
            etiqueta="Nombres"
            autoComplete="given-name"
            error={errors.nombres}
            {...register("nombres")}
          />
          <Campo
            etiqueta="Apellidos"
            autoComplete="family-name"
            error={errors.apellidos}
            {...register("apellidos")}
          />
          <Campo
            etiqueta="Correo"
            type="email"
            autoComplete="email"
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
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creando cuenta" : "Crear cuenta"}
          </Button>
        </FieldGroup>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <Link
          to="/entrar"
          state={{ desde }}
          className="font-medium text-(--azul) underline"
        >
          Entrar
        </Link>
      </p>
    </div>
  )
}
