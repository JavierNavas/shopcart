import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { Link, Navigate, useLocation, useNavigate } from "react-router"

import { mensajeDeError } from "@/api/errores"
import { destinoTrasEntrar } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { esquemaAcceso, type DatosAcceso } from "@/features/sesion/esquemas"

export function Entrar() {
  const { usuario, entrar } = useSesion()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const { desde, aviso } =
    (ubicacion.state as { desde?: string; aviso?: string } | null) ?? {}
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosAcceso>({ resolver: zodResolver(esquemaAcceso) })

  const enviar = handleSubmit(async (datos) => {
    setErrorGeneral(undefined)
    try {
      const { rol } = await entrar(datos)
      await navegar(destinoTrasEntrar(rol, desde), { replace: true })
    } catch (error) {
      setErrorGeneral(mensajeDeError(error))
    }
  })

  if (usuario && !isSubmitting) {
    return <Navigate to={destinoTrasEntrar(usuario.rol, desde)} replace />
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="mb-6 font-heading text-3xl font-bold">Entrar</h1>
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <FieldGroup>
          {aviso && !errorGeneral && (
            <Alert>
              <AlertDescription>{aviso}</AlertDescription>
            </Alert>
          )}
          {errorGeneral && (
            <Alert variant="destructive">
              <AlertDescription>{errorGeneral}</AlertDescription>
            </Alert>
          )}
          <Campo
            etiqueta="Correo"
            type="email"
            autoComplete="username"
            error={errors.correo}
            {...register("correo")}
          />
          <Campo
            etiqueta="Contraseña"
            type="password"
            autoComplete="current-password"
            error={errors.contrasena}
            {...register("contrasena")}
          />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Entrando" : "Entrar"}
          </Button>
        </FieldGroup>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">
        ¿No tienes cuenta?{" "}
        <Link
          to="/registro"
          state={{ desde }}
          className="font-medium text-(--azul) underline"
        >
          Crear cuenta
        </Link>
      </p>
    </div>
  )
}
