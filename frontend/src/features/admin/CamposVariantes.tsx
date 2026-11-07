import { Plus, X } from "lucide-react"
import { useFieldArray, useFormContext } from "react-hook-form"

import { Campo } from "@/components/comunes/Campo"
import { Button } from "@/components/ui/button"

import {
  MAX_ATRIBUTOS,
  MAX_VARIANTES,
  type FormularioProductoNuevo,
} from "./esquemasProducto"

type FormularioConVariantes = Pick<FormularioProductoNuevo, "variantes">

function CamposAtributos({ variante }: { variante: number }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<FormularioConVariantes>()
  const { fields, append, remove } = useFieldArray({
    control,
    name: `variantes.${variante}.atributos`,
  })
  const errores = errors.variantes?.[variante]?.atributos

  return (
    <div className="flex flex-col items-start gap-3">
      {fields.map((campo, indice) => (
        <div key={campo.id} className="flex w-full items-start gap-2">
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <Campo
              etiqueta="Atributo"
              placeholder="Talla"
              error={errores?.[indice]?.nombre}
              {...register(`variantes.${variante}.atributos.${indice}.nombre`)}
            />
            <Campo
              etiqueta="Valor"
              placeholder="M"
              error={errores?.[indice]?.valor}
              {...register(`variantes.${variante}.atributos.${indice}.valor`)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="mt-7"
            aria-label={`Quitar fila ${indice + 1} de la variante ${variante + 1}`}
            onClick={() => remove(indice)}
          >
            <X />
          </Button>
        </div>
      ))}
      {fields.length < MAX_ATRIBUTOS && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => append({ nombre: "", valor: "" })}
        >
          <Plus data-icon="inline-start" />
          Agregar atributo
        </Button>
      )}
    </div>
  )
}

export const VARIANTE_VACIA = {
  sku: "",
  precio: "",
  existenciaInicial: "",
  atributos: [],
}

export function CamposDeVariante({ indice }: { indice: number }) {
  const {
    register,
    formState: { errors },
  } = useFormContext<FormularioConVariantes>()
  const error = errors.variantes?.[indice]

  return (
    <>
      <Campo
        etiqueta="SKU"
        autoComplete="off"
        error={error?.sku}
        {...register(`variantes.${indice}.sku`)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etiqueta="Precio"
          inputMode="decimal"
          error={error?.precio}
          {...register(`variantes.${indice}.precio`)}
        />
        <Campo
          etiqueta="Existencia inicial (opcional)"
          inputMode="numeric"
          error={error?.existenciaInicial}
          {...register(`variantes.${indice}.existenciaInicial`)}
        />
      </div>
      <CamposAtributos variante={indice} />
    </>
  )
}

export function CamposVariantes() {
  const { control } = useFormContext<FormularioConVariantes>()
  const { fields, append, remove } = useFieldArray({
    control,
    name: "variantes",
  })

  return (
    <div className="flex flex-col items-start gap-3">
      <h2 className="font-heading text-xl font-bold">Variantes</h2>
      {fields.map((campo, indice) => (
        <fieldset
          key={campo.id}
          aria-label={`Variante ${indice + 1}`}
          className="flex w-full flex-col gap-3 rounded-lg border p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">Variante {indice + 1}</span>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(indice)}
                aria-label={`Quitar variante ${indice + 1}`}
              >
                Quitar
              </Button>
            )}
          </div>
          <CamposDeVariante indice={indice} />
        </fieldset>
      ))}
      {fields.length < MAX_VARIANTES && (
        <Button
          type="button"
          variant="outline"
          onClick={() => append(VARIANTE_VACIA)}
        >
          <Plus data-icon="inline-start" />
          Agregar variante
        </Button>
      )}
    </div>
  )
}
