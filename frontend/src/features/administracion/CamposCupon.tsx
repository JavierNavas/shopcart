import { useId } from "react"
import {
  Controller,
  useFormContext,
  useWatch,
  type FieldErrors,
} from "react-hook-form"

import { TIPOS_CUPON, type Cupon, type TipoCupon } from "@/api/cupones"
import { Campo } from "@/components/comunes/Campo"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOpcionesCategoria } from "@/features/admin/CamposProducto"

import type { FormularioCupon } from "./esquemaCupon"

const ETIQUETAS_TIPO: Record<TipoCupon, string> = {
  PORCENTAJE: "Porcentaje",
  MONTO: "Monto fijo",
}

/** `Select` no admite un valor vacío como opción elegida. */
const TODA_LA_TIENDA = "todas"

function CampoCategoria({ cupon }: { cupon?: Cupon }) {
  const id = useId()
  const { control } = useFormContext<FormularioCupon>()
  const { opciones, fallo } = useOpcionesCategoria(
    cupon?.idCategoria
      ? {
          idCategoria: cupon.idCategoria,
          categoria: cupon.nombreCategoria ?? "",
        }
      : undefined
  )
  const items = [
    { value: TODA_LA_TIENDA, label: "Toda la tienda" },
    ...opciones,
  ]

  return (
    <Controller
      control={control}
      name="idCategoria"
      render={({ field }) => (
        <Field>
          <FieldLabel htmlFor={id}>Categoría</FieldLabel>
          <Select
            items={items}
            value={field.value || TODA_LA_TIENDA}
            onValueChange={(valor: string | null) =>
              field.onChange(!valor || valor === TODA_LA_TIENDA ? "" : valor)
            }
          >
            <SelectTrigger
              id={id}
              ref={field.ref}
              aria-label="Categoría"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {items.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {fallo && (
            <FieldError>No se pudieron cargar las categorías.</FieldError>
          )}
        </Field>
      )}
    />
  )
}

interface Props {
  cupon?: Cupon
  errors: FieldErrors<FormularioCupon>
}

export function CamposCupon({ cupon, errors }: Props) {
  const { control, register } = useFormContext<FormularioCupon>()
  const idActivo = useId()
  const tipo = useWatch({ control, name: "tipo" })

  return (
    <FieldGroup>
      <Campo
        etiqueta="Código"
        autoComplete="off"
        disabled={Boolean(cupon)}
        error={errors.codigo}
        {...register("codigo")}
      />
      <Campo
        etiqueta="Descripción (opcional)"
        autoComplete="off"
        error={errors.descripcion}
        {...register("descripcion")}
      />
      <Controller
        control={control}
        name="tipo"
        render={({ field }) => (
          <RadioGroup
            aria-label="Tipo de descuento"
            className="flex flex-wrap gap-4"
            value={field.value}
            onValueChange={field.onChange}
          >
            {TIPOS_CUPON.map((tipo) => (
              <label key={tipo} className="flex items-center gap-2 text-sm">
                <RadioGroupItem value={tipo} />
                {ETIQUETAS_TIPO[tipo]}
              </label>
            ))}
          </RadioGroup>
        )}
      />
      <Campo
        etiqueta={tipo === "PORCENTAJE" ? "Valor (%)" : "Valor (Q)"}
        inputMode="decimal"
        autoComplete="off"
        error={errors.valor}
        {...register("valor")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Vigente desde"
          type="datetime-local"
          step={1}
          error={errors.vigenteDesde}
          {...register("vigenteDesde")}
        />
        <Campo
          etiqueta="Vigente hasta"
          type="datetime-local"
          step={1}
          error={errors.vigenteHasta}
          {...register("vigenteHasta")}
        />
      </div>
      <Campo
        etiqueta="Monto mínimo de compra"
        inputMode="decimal"
        placeholder="0.00"
        autoComplete="off"
        error={errors.montoMinimo}
        {...register("montoMinimo")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Límite total de usos"
          inputMode="numeric"
          placeholder="Sin límite"
          autoComplete="off"
          error={errors.limiteTotal}
          {...register("limiteTotal")}
        />
        <Campo
          etiqueta="Límite por cliente"
          inputMode="numeric"
          placeholder="Sin límite"
          autoComplete="off"
          error={errors.limitePorCliente}
          {...register("limitePorCliente")}
        />
      </div>
      <CampoCategoria cupon={cupon} />
      {cupon && (
        <Controller
          control={control}
          name="activo"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Checkbox
                id={idActivo}
                checked={field.value}
                onCheckedChange={field.onChange}
              />
              <FieldLabel htmlFor={idActivo}>Cupón activo</FieldLabel>
            </Field>
          )}
        />
      )}
    </FieldGroup>
  )
}
