import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { FormProvider, useForm, type Path } from "react-hook-form"
import { useNavigate } from "react-router"

import { codigoDeError, erroresDeCampo, mensajeDeError } from "@/api/errores"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"

import { CamposProducto } from "./CamposProducto"
import { CamposVariantes } from "./CamposVariantes"
import {
  esquemaProductoNuevo,
  type DatosProductoNuevo,
  type FormularioProductoNuevo,
} from "./esquemasProducto"
import { VolverAProductos } from "./VolverAProductos"
import { useCrearProducto } from "./useProductosAdmin"

export function ProductoNuevo() {
  const navegar = useNavigate()
  const crear = useCrearProducto()
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const formulario = useForm<
    FormularioProductoNuevo,
    unknown,
    DatosProductoNuevo
  >({
    resolver: zodResolver(esquemaProductoNuevo),
    defaultValues: {
      idCategoria: "",
      nombre: "",
      descripcion: "",
      imagenes: [],
      variantes: [
        { sku: "", precio: "", existenciaInicial: "", atributos: [] },
      ],
    },
  })

  const enviar = formulario.handleSubmit((datos) => {
    setErrorGeneral(undefined)
    crear.mutate(datos, {
      onSuccess: ({ idProducto }) =>
        void navegar(`/panel/productos/${idProducto}`, { replace: true }),
      onError: (error) => {
        const campos = Object.entries(erroresDeCampo(error))
        // El API no dice cuál SKU chocó: con una sola variante no hay duda.
        if (
          codigoDeError(error) === "SKU_DUPLICADO" &&
          datos.variantes.length === 1
        ) {
          formulario.setError("variantes.0.sku", {
            message: mensajeDeError(error),
          })
        } else if (campos.length > 0) {
          for (const [campo, message] of campos) {
            formulario.setError(campo as Path<FormularioProductoNuevo>, {
              message,
            })
          }
        } else {
          setErrorGeneral(mensajeDeError(error))
        }
      },
    })
  })

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <VolverAProductos />
      <h1 className="font-heading text-3xl font-bold">Nuevo producto</h1>
      <FormProvider {...formulario}>
        <form onSubmit={(e) => void enviar(e)} noValidate>
          <FieldGroup>
            {errorGeneral && (
              <Alert variant="destructive">
                <AlertDescription>{errorGeneral}</AlertDescription>
              </Alert>
            )}
            <CamposProducto />
            <CamposVariantes />
            <Button
              type="submit"
              size="lg"
              className="self-start"
              disabled={crear.isPending}
            >
              Guardar
            </Button>
          </FieldGroup>
        </form>
      </FormProvider>
    </div>
  )
}
