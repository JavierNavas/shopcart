import {
  QueryClient,
  QueryClientProvider,
  useIsMutating,
  useQuery,
} from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { AxiosError, AxiosHeaders } from "axios"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { cancelarCheckout, type Checkout } from "@/api/checkout"
import { toast } from "@/components/ui/toast"

import { useLiberarReserva } from "./useCheckout"

vi.mock("@/api/checkout", async (original) => ({
  ...(await original<typeof import("@/api/checkout")>()),
  cancelarCheckout: vi.fn(),
}))
vi.mock("@/auth/SesionProvider", () => ({
  useSesion: () => ({ usuario: { idUsuario: 1, rol: "CLIENTE" } }),
}))
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }))

const fallo = (status: number) =>
  new AxiosError("fallo", undefined, undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { code: "X", message: "Mensaje del API" } },
  })

function preparar(usarExtra: () => unknown = () => null) {
  const consultas = new QueryClient()
  const envoltura = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={consultas}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return renderHook(
    () => ({
      liberar: useLiberarReserva(),
      cambiosEnCurso: useIsMutating({ mutationKey: ["carrito"] }),
      extra: usarExtra(),
    }),
    { wrapper: envoltura }
  )
}

describe("useLiberarReserva", () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([404, 409])(
    "si ya no estaba activa (%i) no lo presenta como error",
    async (status) => {
      vi.mocked(cancelarCheckout).mockRejectedValue(fallo(status))
      const { result } = preparar()

      act(() => result.current.liberar.mutate(1))

      await waitFor(() => expect(result.current.liberar.isError).toBe(true))
      expect(toast.add).not.toHaveBeenCalled()
    }
  )

  it("un fallo real sí se avisa", async () => {
    vi.mocked(cancelarCheckout).mockRejectedValue(fallo(500))
    const { result } = preparar()

    act(() => result.current.liberar.mutate(1))

    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce())
  })

  it("bloquea los demás cambios del carrito mientras libera", async () => {
    vi.mocked(cancelarCheckout).mockReturnValue(new Promise(() => {}))
    const { result } = preparar()

    act(() => result.current.liberar.mutate(1))

    await waitFor(() => expect(result.current.cambiosEnCurso).toBe(1))
  })

  it("sigue ocupado hasta que el carrito se vuelve a leer", async () => {
    vi.mocked(cancelarCheckout).mockResolvedValue({} as Checkout)
    let terminarLectura: (valor: null) => void = () => {}
    let lecturas = 0
    const { result } = preparar(() =>
      useQuery({
        queryKey: ["carrito", 1],
        queryFn: () => {
          lecturas += 1
          if (lecturas === 1) return null
          return new Promise<null>((resolver) => {
            terminarLectura = resolver
          })
        },
      })
    )
    await waitFor(() => expect(lecturas).toBe(1))

    act(() => result.current.liberar.mutate(1))

    await waitFor(() => expect(lecturas).toBe(2))
    expect(result.current.liberar.isPending).toBe(true)

    act(() => terminarLectura(null))
    await waitFor(() => expect(result.current.liberar.isSuccess).toBe(true))
  })
})
