import { zodResolver } from "@hookform/resolvers/zod"
import { useId, useState } from "react"
import { Controller, FormProvider, useForm, type Path } from "react-hook-form"
import { useParams } from "react-router"

import type { ProductoAdmin } from "@/api/adminCatalogo"
import { codigoDeError, erroresDeCampo, mensajeDeError } from "@/api/errores"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { entero, MAX_ID } from "@/features/tienda/filtros"

import { CamposProducto } from "./CamposProducto"
import {
  esquemaProductoEdicion,
  repartirErrores,
  type DatosProductoEdicion,
  type FormularioProductoEdicion,
} from "./esquemasProducto"
import { VariantesProducto } from "./VariantesProducto"
import { VolverAProductos } from "./VolverAProductos"
import { useActualizarProducto, useProductoAdmin } from "./useProductosAdmin"

const valoresDe = (producto: ProductoAdmin) => ({
  idCategoria: String(producto.idCategoria),
  nombre: producto.nombre,
  descripcion: producto.descripcion ?? "",
  imagenes: producto.imagenes.map((url) => ({ url })),
  activo: producto.activo,
})

function FormEdicion({ producto }: { producto: ProductoAdmin }) {
  const idActivo = useId()
  const actualizar = useActualizarProducto(producto.idProducto)
  const [errorGeneral, setErrorGeneral] = useState<string>()
  const [desactualizado, setDesactualizado] = useState(false)
  // La versión de lo que está en pantalla, no la última recibida: una recarga de fondo no cambia lo que se editó.
  const [version, setVersion] = useState(producto.versionEdicion)
  const formulario = useForm<
    FormularioProductoEdicion,
    unknown,
    DatosProductoEdicion
  >({
    resolver: zodResolver(esquemaProductoEdicion),
    defaultValues: valoresDe(producto),
  })

  const cargarLoReciente = () => {
    formulario.reset(valoresDe(producto))
    setVersion(producto.versionEdicion)
    setErrorGeneral(undefined)
    setDesactualizado(false)
  }

  const enviar = formulario.handleSubmit((datos) => {
    setErrorGeneral(undefined)
    actualizar.mutate(
      { ...datos, versionEdicion: version },
      {
        onSuccess: ({ versionEdicion }) => {
          setVersion(versionEdicion)
          toast.add({ title: "Producto guardado" })
        },
        onError: (error) => {
          setDesactualizado(codigoDeError(error) === "EDICION_DESACTUALIZADA")
          const { campos, completo } = repartirErrores(erroresDeCampo(error))
          if (!completo) setErrorGeneral(mensajeDeError(error))
          for (const [campo, message] of campos) {
            formulario.setError(campo as Path<FormularioProductoEdicion>, {
              message,
            })
          }
        },
      }
    )
  })

  return (
    <FormProvider {...formulario}>
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <FieldGroup>
          {errorGeneral && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-col items-start gap-2">
                {errorGeneral}
                {desactualizado && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cargarLoReciente}
                  >
                    Cargar lo más reciente
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          <CamposProducto actual={producto} />
          <Controller
            control={formulario.control}
            name="activo"
            render={({ field }) => (
              <Field orientation="horizontal">
                <Checkbox
                  id={idActivo}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
                <FieldLabel htmlFor={idActivo}>Activo</FieldLabel>
              </Field>
            )}
          />
          <Button
            type="submit"
            size="lg"
            className="self-start"
            disabled={actualizar.isPending}
          >
            Guardar
          </Button>
        </FieldGroup>
      </form>
    </FormProvider>
  )
}

export function ProductoEditar() {
  const { id } = useParams()
  const idProducto = entero(id, MAX_ID) ?? null
  const producto = useProductoAdmin(idProducto)

  if (
    idProducto === null ||
    codigoDeError(producto.error) === "NO_ENCONTRADO"
  ) {
    return (
      <div className="flex flex-col gap-4">
        <VolverAProductos />
        <EstadoVacio
          titulo="Este producto no existe"
          descripcion="Puede que se haya eliminado o que el enlace esté incompleto."
        />
      </div>
    )
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <VolverAProductos />
      <h1 className="font-heading text-3xl font-bold">Editar producto</h1>
      {producto.data ? (
        <>
          <FormEdicion
            key={producto.data.idProducto}
            producto={producto.data}
          />
          <VariantesProducto producto={producto.data} />
        </>
      ) : producto.isFetching ? (
        <Cargando />
      ) : (
        <EstadoError
          error={producto.error}
          reintentar={() => void producto.refetch()}
        />
      )}
    </div>
  )
}
