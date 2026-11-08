import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Direccion } from "@/lib/ordenUrl"

const NOMBRES = { asc: "ascendente", desc: "descendente" } as const

interface Props {
  columnas: { id: string; titulo: string }[]
  orden?: { columna: string; direccion: Direccion }
  alOrdenar: (columna: string, direccion: Direccion) => void
  className?: string
}

/** Sustituye a los encabezados cuando la pantalla angosta oculta alguna columna ordenable. */
export function SelectorOrden({
  columnas,
  orden,
  alOrdenar,
  className,
}: Props) {
  const items = columnas.flatMap(({ id, titulo }) =>
    (["asc", "desc"] as const).map((direccion) => ({
      value: `${id}:${direccion}`,
      label: `${titulo} (${NOMBRES[direccion]})`,
      columna: id,
      direccion,
    }))
  )

  return (
    <div className={className}>
      <Select
        items={items}
        value={orden ? `${orden.columna}:${orden.direccion}` : null}
        onValueChange={(valor: string | null) => {
          const elegido = items.find((item) => item.value === valor)
          if (elegido) alOrdenar(elegido.columna, elegido.direccion)
        }}
      >
        <SelectTrigger aria-label="Ordenar por" className="w-60">
          <SelectValue placeholder="Ordenar por" />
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
    </div>
  )
}
