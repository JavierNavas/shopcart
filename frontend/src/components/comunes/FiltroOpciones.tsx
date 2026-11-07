import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const TODOS = "todos"

interface Props<Valor extends string> {
  /** Nombre del filtro para lectores de pantalla, por ejemplo «Filtrar por estado». */
  etiqueta: string
  todos: string
  opciones: { value: Valor; label: string }[]
  valor?: Valor
  alCambiar: (valor: Valor | undefined) => void
}

export function FiltroOpciones<Valor extends string>({
  etiqueta,
  todos,
  opciones,
  valor,
  alCambiar,
}: Props<Valor>) {
  const items = [{ value: TODOS, label: todos }, ...opciones]

  return (
    <Select
      items={items}
      value={valor ?? TODOS}
      onValueChange={(nuevo: string | null) => {
        if (!nuevo) return
        alCambiar(nuevo === TODOS ? undefined : (nuevo as Valor))
      }}
    >
      <SelectTrigger aria-label={etiqueta} className="w-52">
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
  )
}
