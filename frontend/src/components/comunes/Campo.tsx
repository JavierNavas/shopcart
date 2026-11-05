import { useId, type ComponentProps } from "react"
import type { FieldError as ErrorDeCampo } from "react-hook-form"

import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

interface Props extends ComponentProps<typeof Input> {
  etiqueta: string
  error?: ErrorDeCampo
}

export function Campo({ etiqueta, error, ...entrada }: Props) {
  const id = useId()
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{etiqueta}</FieldLabel>
      <Input id={id} aria-invalid={Boolean(error)} {...entrada} />
      {error && <FieldError>{error.message}</FieldError>}
    </Field>
  )
}
