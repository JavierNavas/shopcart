import { useId, useState, type FormEvent } from "react"
import { Link } from "react-router"

import { Campo } from "@/components/comunes/Campo"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { cn } from "@/lib/utils"

import type { FiltrosCatalogo } from "./filtros"
import { useCategorias, useFiltrosCatalogo } from "./useCatalogo"

function FiltroCategorias({ alElegir }: { alElegir?: () => void }) {
  const { filtros, buscarCon } = useFiltrosCatalogo()
  const categorias = useCategorias()

  const opciones = [
    { id: undefined, nombre: "Todas" },
    ...(categorias.data ?? []).map((categoria) => ({
      id: categoria.idCategoria,
      nombre: categoria.nombre,
    })),
  ]

  return (
    <nav aria-label="Categorías" className="flex flex-col gap-0.5">
      {opciones.map(({ id, nombre }) => {
        const activa = filtros.categoria === id
        return (
          <Link
            key={nombre}
            to={{ search: buscarCon({ categoria: id }) }}
            aria-current={activa ? "true" : undefined}
            onClick={alElegir}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm hover:bg-muted",
              activa && "bg-muted font-semibold text-(--azul)"
            )}
          >
            {nombre}
          </Link>
        )
      })}
    </nav>
  )
}

function aPrecio(valor: FormDataEntryValue | null) {
  const texto = String(valor ?? "").trim()
  return texto === "" ? undefined : Number(texto)
}

function FiltroPrecio({
  filtros,
  alAplicar,
}: {
  filtros: FiltrosCatalogo
  alAplicar: (min?: number, max?: number) => void
}) {
  const [error, setError] = useState("")

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const min = aPrecio(datos.get("min"))
    const max = aPrecio(datos.get("max"))

    if ([min, max].some((v) => v !== undefined && !(v >= 0))) {
      setError("Escribe montos válidos")
    } else if (min !== undefined && max !== undefined && min > max) {
      setError("El mínimo no puede ser mayor que el máximo")
    } else {
      setError("")
      alAplicar(min, max)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Campo
          etiqueta="Precio mínimo"
          name="min"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          defaultValue={filtros.precioMin}
        />
        <Campo
          etiqueta="Precio máximo"
          name="max"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          defaultValue={filtros.precioMax}
        />
      </div>
      {error && <FieldError>{error}</FieldError>}
      <Button type="submit" variant="outline" size="sm">
        Aplicar precio
      </Button>
    </form>
  )
}

export function PanelFiltros({ alElegir }: { alElegir?: () => void }) {
  const { filtros, cambiar } = useFiltrosCatalogo()
  const idDisponibles = useId()

  return (
    <div className="flex flex-col gap-5">
      <FiltroCategorias alElegir={alElegir} />
      <FiltroPrecio
        // Los campos no son controlados: se reinician si la URL cambia el rango.
        key={`${filtros.precioMin}-${filtros.precioMax}`}
        filtros={filtros}
        alAplicar={(precioMin, precioMax) => {
          cambiar({ precioMin, precioMax })
          alElegir?.()
        }}
      />
      <Field orientation="horizontal">
        <Checkbox
          id={idDisponibles}
          checked={filtros.disponibles}
          onCheckedChange={(disponibles) => cambiar({ disponibles })}
        />
        <FieldLabel htmlFor={idDisponibles}>Solo disponibles</FieldLabel>
      </Field>
    </div>
  )
}
