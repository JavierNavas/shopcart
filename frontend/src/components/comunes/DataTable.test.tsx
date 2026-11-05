import { fireEvent, render, screen, cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable, type Columna } from "./DataTable"

interface Fila {
  id: number
  nombre: string
}

const columnas: Columna<Fila>[] = [
  { id: "nombre", titulo: "Nombre", ordenable: true, celda: (f) => f.nombre },
]

const base = {
  columnas,
  idFila: (f: Fila) => f.id,
  tituloVacio: "Sin resultados",
  page: 1,
  pageSize: 20,
  total: 45,
  alCambiarPagina: vi.fn(),
  alOrdenar: vi.fn(),
  reintentar: vi.fn(),
}

describe("DataTable del lado del servidor", () => {
  afterEach(cleanup)

  it("muestra las filas y el rango de la página", () => {
    render(<DataTable {...base} filas={[{ id: 1, nombre: "Ana" }]} />)

    expect(screen.getByRole("cell", { name: "Ana" })).toBeTruthy()
    expect(screen.getByText("1 a 20 de 45")).toBeTruthy()
  })

  it("pide la página siguiente al servidor", () => {
    const alCambiarPagina = vi.fn()
    render(
      <DataTable
        {...base}
        filas={[{ id: 1, nombre: "Ana" }]}
        alCambiarPagina={alCambiarPagina}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }))

    expect(alCambiarPagina).toHaveBeenCalledWith(2)
  })

  it("no deja pasar de la última página", () => {
    render(<DataTable {...base} page={3} filas={[{ id: 1, nombre: "Ana" }]} />)

    const siguiente = screen.getByRole<HTMLButtonElement>("button", {
      name: "Página siguiente",
    })
    expect(siguiente.disabled).toBe(true)
  })

  it("pide ordenar al servidor y alterna la dirección", () => {
    const alOrdenar = vi.fn()
    const { rerender } = render(
      <DataTable
        {...base}
        filas={[{ id: 1, nombre: "Ana" }]}
        alOrdenar={alOrdenar}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ordenar por Nombre" }))
    expect(alOrdenar).toHaveBeenLastCalledWith("nombre", "asc")

    rerender(
      <DataTable
        {...base}
        filas={[{ id: 1, nombre: "Ana" }]}
        alOrdenar={alOrdenar}
        orden={{ columna: "nombre", direccion: "asc" }}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "Ordenar por Nombre" }))
    expect(alOrdenar).toHaveBeenLastCalledWith("nombre", "desc")
  })

  it("muestra el estado de carga", () => {
    render(<DataTable {...base} filas={[]} cargando />)

    expect(screen.getByRole("status", { name: "Cargando" })).toBeTruthy()
  })

  it("muestra el estado vacío", () => {
    render(<DataTable {...base} filas={[]} total={0} />)

    expect(screen.getByText("Sin resultados")).toBeTruthy()
  })

  it("muestra el error y permite reintentar", () => {
    const reintentar = vi.fn()
    render(
      <DataTable
        {...base}
        filas={[]}
        error={new Error("x")}
        reintentar={reintentar}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(reintentar).toHaveBeenCalled()
  })

  it("si la página quedó sin filas pero hay datos, permite volver a la primera", () => {
    const alCambiarPagina = vi.fn()
    render(
      <DataTable
        {...base}
        page={3}
        total={40}
        filas={[]}
        alCambiarPagina={alCambiarPagina}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Ir a la primera página" })
    )

    expect(alCambiarPagina).toHaveBeenCalledWith(1)
  })
})
