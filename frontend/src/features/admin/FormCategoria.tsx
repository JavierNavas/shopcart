import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"

import type { CategoriaAdmin, DatosCategoria } from "@/api/adminCatalogo"
import { codigoDeError, mensajeDeError } from "@/api/errores"
import { Campo } from "@/components/comunes/Campo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { esquemaCategoria, type FormularioCategoria } from "./esquemas"
import { useGuardarCategoria } from "./useCategoriasAdmin"

interface Props {
  categoria?: CategoriaAdmin
  alGuardar: () => void
  alCancelar: () => void
}

export function FormCategoria({ categoria, alGuardar, alCancelar }: Props) {
  const guardar = useGuardarCategoria(categoria)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormularioCategoria, unknown, DatosCategoria>({
    resolver: zodResolver(esquemaCategoria),
    defaultValues: {
      nombre: categoria?.nombre ?? "",
      descripcion: categoria?.descripcion ?? "",
    },
  })

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(undefined)
    guardar.mutate(datos, {
      onSuccess: alGuardar,
      onError: (error) => {
        if (codigoDeError(error) === "CATEGORIA_DUPLICADA") {
          setError("nombre", { message: mensajeDeError(error) })
        } else {
          setErrorGeneral(mensajeDeError(error))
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
          etiqueta="Nombre"
          error={errors.nombre}
          {...register("nombre")}
        />
        <Campo
          etiqueta="Descripción (opcional)"
          error={errors.descripcion}
          {...register("descripcion")}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={alCancelar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={guardar.isPending}>
            Guardar
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
