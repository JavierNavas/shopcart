import { Search } from "lucide-react"
import type { FormEvent } from "react"
import { useLocation, useNavigate, useSearchParams } from "react-router"

import { Input } from "@/components/ui/input"

import { escribirFiltros, leerFiltros } from "./filtros"

const RUTA_CATALOGO = "/productos"

export function Buscador() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navegar = useNavigate()
  const enCatalogo = pathname === RUTA_CATALOGO
  const actual = leerFiltros(enCatalogo ? params : new URLSearchParams())

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const q = String(new FormData(evento.currentTarget).get("q") ?? "")
    const siguiente = escribirFiltros({
      ...actual,
      page: 1,
      q: q.trim() || undefined,
    })
    navegar({ pathname: RUTA_CATALOGO, search: `?${siguiente}` })
  }

  return (
    <form
      role="search"
      onSubmit={enviar}
      className="relative order-3 w-full md:order-none md:w-auto md:flex-1"
    >
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        // Se reinicia cuando la URL cambia el texto, por ejemplo al limpiar filtros.
        key={actual.q ?? ""}
        type="search"
        name="q"
        maxLength={100}
        defaultValue={actual.q}
        aria-label="Buscar productos"
        className="bg-white pl-9 text-foreground"
        placeholder="Buscar por nombre o SKU"
      />
    </form>
  )
}
