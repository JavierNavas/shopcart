import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"

import type { CategoriaAdmin, DatosCategoria } from "@/api/adminCatalogo"
import { codigoDeError, mensajeDeError } from "@/api/errores"
import {
  AvisoGuardado,
  esEdicionDesactualizada,
} from "@/components/comunes/AvisoGuardado"
import { Campo } from "@/components/comunes/Campo"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { esquemaCategoria, type FormularioCategoria } from "./esquemas"
import { useGuardarCategoria } from "./useCategoriasAdmin"

interface Props {
  categoria?: CategoriaAdmin
  alGuardar: () => void
  alCancelar: () => void
  alCargarReciente: () => void
}

export function FormCategoria({
  categoria,
  alGuardar,
  alCancelar,
  alCargarReciente,
}: Props) {
  const guardar = useGuardarCategoria(categoria)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const [desactualizado, setDesactualizado] = useState(false)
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
          setDesactualizado(esEdicionDesactualizada(error))
        }
      },
    })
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
