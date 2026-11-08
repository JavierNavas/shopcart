import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { describe, expect, it } from "vitest"

import { escribirOrden, leerOrden, type Orden } from "./ordenUrl"
import { useFiltrosUrl } from "./useFiltrosUrl"

interface Filtros extends Orden<"total"> {
  estado?: string
  page: number
}

const leer = (params: URLSearchParams): Filtros => ({
  ...(params.get("estado") ? { estado: params.get("estado")! } : {}),
  ...leerOrden(params, ["total"] as const),
  page: Number(params.get("page") ?? 1),
})

function escribir({ estado, page, ...orden }: Filtros) {
  const params = new URLSearchParams()
  if (estado) params.set("estado", estado)
  escribirOrden(params, orden)
  if (page > 1) params.set("page", String(page))
  return params
}

function preparar(url: string) {
  const { result } = renderHook(
    () => ({ ...useFiltrosUrl(leer, escribir), ubicacion: useLocation() }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
      ),
    }
  )
  return result
}

describe("filtros en la URL", () => {
  it("lee los filtros de la URL", () => {
    const resultado = preparar("/x?estado=Pagado&page=3")

    expect(resultado.current.filtros).toEqual({ estado: "Pagado", page: 3 })
  })

  it("cambiar un filtro vuelve a la primera página y conserva lo demás", () => {
    const resultado = preparar("/x?estado=Pagado&sort=total&order=asc&page=3")

    act(() => resultado.current.cambiar({ estado: "Enviado" }))

    expect(resultado.current.ubicacion.search).toBe(
      "?estado=Enviado&sort=total&order=asc"
    )
  })

  it("cambiar de página no toca los filtros", () => {
    const resultado = preparar("/x?estado=Pagado")

    act(() => resultado.current.cambiar({ page: 2 }))

    expect(resultado.current.ubicacion.search).toBe("?estado=Pagado&page=2")
  })

  it("quitar un filtro lo saca de la URL", () => {
    const resultado = preparar("/x?estado=Pagado&page=2")

    act(() => resultado.current.cambiar({ estado: undefined }))

    expect(resultado.current.ubicacion.search).toBe("")
  })

  it("limpiar quita los filtros pero conserva el orden elegido", () => {
    const resultado = preparar("/x?estado=Pagado&sort=total&order=desc&page=4")

    act(() => resultado.current.limpiar())

    expect(resultado.current.ubicacion.search).toBe("?sort=total&order=desc")
  })
})
