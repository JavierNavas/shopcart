import { Plus, X } from "lucide-react"
import { useId } from "react"
import {
  Controller,
  useFieldArray,
  useFormContext,
  type FieldError as ErrorDeCampo,
} from "react-hook-form"

import { Campo } from "@/components/comunes/Campo"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import type { FormularioProductoNuevo } from "./esquemasProducto"
import { useCategoriasAdmin } from "./useCategoriasAdmin"

const MAX_IMAGENES = 10

export type FormularioBase = Pick<
  FormularioProductoNuevo,
  "idCategoria" | "nombre" | "descripcion" | "imagenes"
>

interface CategoriaActual {
  idCategoria: number
  categoria: string
}

/** Las inactivas no se ofrecen, salvo la que el producto ya tiene. */
export function useOpcionesCategoria(actual?: CategoriaActual) {
  const categorias = useCategoriasAdmin()
  const activas = (categorias.data ?? [])
    .filter((c) => c.activa || c.idCategoria === actual?.idCategoria)
    .map((c) => ({ value: String(c.idCategoria), label: c.nombre }))
  const opciones =
    activas.length === 0 && actual
      ? [{ value: String(actual.idCategoria), label: actual.categoria }]
      : activas

  return { opciones, fallo: categorias.isError && !categorias.data }
}

function CampoCategoria({ actual }: { actual?: CategoriaActual }) {
  const id = useId()
  const { control } = useFormContext<FormularioBase>()
  const { opciones, fallo } = useOpcionesCategoria(actual)

  return (
    <Controller
      control={control}
      name="idCategoria"
      render={({ field, fieldState: { error } }) => (
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor={id}>Categoría</FieldLabel>
          <Select
            items={opciones}
            value={field.value || null}
            onValueChange={(valor: string | null) =>
              field.onChange(valor ?? "")
            }
          >
            <SelectTrigger
              id={id}
              ref={field.ref}
              aria-label="Categoría"
              aria-invalid={Boolean(error)}
              className="w-full"
            >
              <SelectValue placeholder="Sin elegir" />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {opciones.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {error && <FieldError>{error.message}</FieldError>}
          {fallo && (
            <FieldError>No se pudieron cargar las categorías.</FieldError>
          )}
        </Field>
      )}
    />
  )
}

function CamposImagenes() {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<FormularioBase>()
  const { fields, append, remove } = useFieldArray({
    control,
    name: "imagenes",
  })

  return (
    <div className="flex flex-col items-start gap-3">
      <h2 className="font-heading text-xl font-bold">Imágenes</h2>
      <p className="text-sm text-muted-foreground">
        Una URL http(s) o una ruta como /catalogo/ropa.svg. La primera es la
        principal.
      </p>
      {fields.map((campo, indice) => (
        <div key={campo.id} className="flex w-full items-start gap-2">
          <div className="min-w-0 flex-1">
            <Campo
              etiqueta={`Imagen ${indice + 1}`}
              error={errors.imagenes?.[indice]?.url as ErrorDeCampo | undefined}
              {...register(`imagenes.${indice}.url`)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="mt-7"
            aria-label={`Quitar enlace ${indice + 1}`}
            onClick={() => remove(indice)}
          >
            <X />
          </Button>
        </div>
      ))}
      {fields.length < MAX_IMAGENES && (
        <Button
          type="button"
          variant="outline"
          onClick={() => append({ url: "" })}
        >
          <Plus data-icon="inline-start" />
          Agregar imagen
        </Button>
      )}
    </div>
  )
}

/** Lo común a crear y a editar. */
export function CamposProducto({ actual }: { actual?: CategoriaActual }) {
  const {
    register,
    formState: { errors },
  } = useFormContext<FormularioBase>()

  return (
    <>
      <CampoCategoria actual={actual} />
      <Campo
        etiqueta="Nombre del producto"
        error={errors.nombre}
        {...register("nombre")}
      />
      <Campo
        etiqueta="Descripción (opcional)"
        error={errors.descripcion}
        {...register("descripcion")}
      />
      <CamposImagenes />
    </>
  )
}
