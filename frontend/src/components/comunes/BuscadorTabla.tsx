import { Search } from "lucide-react"
import type { FormEvent } from "react"

import { Input } from "@/components/ui/input"

interface Props {
  etiqueta: string
  placeholder: string
  valor?: string
  alBuscar: (texto: string | undefined) => void
}

export function BuscadorTabla({
  etiqueta,
  placeholder,
  valor,
  alBuscar,
}: Props) {
  const buscar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const texto = new FormData(evento.currentTarget).get("q")
    alBuscar(String(texto ?? "").trim() || undefined)
  }

  return (
    <form
      role="search"
      onSubmit={buscar}
      className="relative sm:min-w-64 sm:flex-1"
    >
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        key={valor ?? ""}
        type="search"
        name="q"
        maxLength={100}
        defaultValue={valor}
        aria-label={etiqueta}
        placeholder={placeholder}
        className="pl-9"
      />
    </form>
  )
}
