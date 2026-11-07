import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Variante } from "@/api/catalogo"

import { AgregarAlCarrito } from "./AgregarAlCarrito"
import { useCarrito } from "./useCarrito"

vi.mock("./useCarrito", async (original) => ({
  ...(await original<typeof import("./useCarrito")>()),
  useCarrito: vi.fn(),
  useTieneCarrito: () => true,
  useAgregarAlCarrito: () => ({ mutate: vi.fn(), isPending: false }),
}))

const variante = (existenciaDisponible: number) =>
  ({
    idVariante: 7,
    existenciaDisponible,
    disponible: existenciaDisponible > 0,
  }) as Variante

const conLinea = (cantidad: number, existenciaDisponible: number) =>
  vi.mocked(useCarrito).mockReturnValue({
    data: {
      lineas: [{ idVariante: 7, cantidad, existenciaDisponible }],
    },
  } as unknown as ReturnType<typeof useCarrito>)

const abrir = (disponibleEnTienda: number) =>
  render(
    <MemoryRouter>
      <AgregarAlCarrito
        variante={variante(disponibleEnTienda)}
        nombreProducto="Camisa"
      />
    </MemoryRouter>
  )

describe("agregar con una reserva propia", () => {
  afterEach(cleanup)

  it("lo reservado por el cliente no se resta dos veces", () => {
    // Quedan 5: 3 reservadas por este cliente, así que la tienda muestra 2 y su carrito 5.
    conLinea(3, 5)

    abrir(2)

    expect(screen.queryByText(/todas las unidades disponibles/)).toBeNull()
    expect(screen.getByRole("button", { name: /Agregar/ })).toBeTruthy()
  })

  it("si reservó todo, dice que ya lo tiene en lugar de desaparecer", () => {
    conLinea(5, 5)

    abrir(0)

    expect(screen.getByText(/todas las unidades disponibles/)).toBeTruthy()
  })

  it("sin línea en el carrito usa lo que muestra la tienda", () => {
    vi.mocked(useCarrito).mockReturnValue({
      data: { lineas: [] },
    } as unknown as ReturnType<typeof useCarrito>)

    abrir(0)

    expect(screen.queryByText(/todas las unidades disponibles/)).toBeNull()
  })
})
