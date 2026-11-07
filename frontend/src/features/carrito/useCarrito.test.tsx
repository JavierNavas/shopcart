import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { cambiarCantidad, type Carrito } from "@/api/carrito"

import { useCambiarCantidad } from "./useCarrito"

vi.mock("@/api/carrito", async (original) => ({
  ...(await original<typeof import("@/api/carrito")>()),
  cambiarCantidad: vi.fn(),
}))
vi.mock("@/auth/SesionProvider", () => ({
  useSesion: () => ({ usuario: { idUsuario: 1, rol: "CLIENTE" } }),
}))

const carrito = (idCheckoutActivo: number | null) =>
  ({ idCheckoutActivo, lineas: [] }) as unknown as Carrito

function preparar(actual: Carrito) {
  const consultas = new QueryClient()
  consultas.setQueryData(["carrito", 1], actual)
  const invalidar = vi.spyOn(consultas, "invalidateQueries")
  const { result } = renderHook(useCambiarCantidad, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={consultas}>{children}</QueryClientProvider>
    ),
  })
  return { result, invalidar }
}

describe("cambiar el carrito con una reserva activa", () => {
  beforeEach(() => vi.clearAllMocks())

  it("refresca el catálogo si las unidades reservadas volvieron a la venta", async () => {
    vi.mocked(cambiarCantidad).mockResolvedValue(carrito(null))
    const { result, invalidar } = preparar(carrito(5))

    act(() => result.current.mutate({ idVariante: 1, cantidad: 1 }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["catalogo"] })
  })

  it("sin reserva no recarga el catálogo por cada cambio", async () => {
    vi.mocked(cambiarCantidad).mockResolvedValue(carrito(null))
    const { result, invalidar } = preparar(carrito(null))

    act(() => result.current.mutate({ idVariante: 1, cantidad: 1 }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidar).not.toHaveBeenCalledWith({ queryKey: ["catalogo"] })
  })
})
