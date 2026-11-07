import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { StrictMode } from "react"
import { MemoryRouter, Route, Routes } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { obtenerCheckout, pagarCheckout, type Checkout } from "@/api/checkout"

import { Pago } from "./Pago"
import { intentoDePago, leerIntento } from "./pagoEnCurso"

vi.mock("@/api/checkout", async (original) => ({
  ...(await original<typeof import("@/api/checkout")>()),
  obtenerCheckout: vi.fn(),
  pagarCheckout: vi.fn(),
}))

const checkout = (cambios: Partial<Checkout>) =>
  ({
    idCheckout: 1,
    estado: "Activo",
    segundosRestantes: 900,
    direccion: {
      nombreRecibe: "Ana Pérez",
      linea1: "6a avenida",
      linea2: null,
      zona: null,
      municipio: "Guatemala",
      departamento: "Guatemala",
      telefono: "55551234",
    },
    lineas: [],
    cupon: null,
    resumen: {
      cantidadArticulos: 1,
      subtotal: 100,
      descuento: 0,
      costoEnvio: 35,
      total: 135,
    },
    ...cambios,
  }) as unknown as Checkout

/** StrictMode, como en `main.tsx`: las e2e corren contra el build y no lo ven. */
function abrirPago() {
  const consultas = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <StrictMode>
      <QueryClientProvider client={consultas}>
        <MemoryRouter initialEntries={["/checkout/1"]}>
          <Routes>
            <Route path="/checkout/:id" element={<Pago />} />
            <Route path="/mis-pedidos/:id" element={<p>Pedido abierto</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>
  )
}

const pedido = { idPedido: 9 } as Awaited<ReturnType<typeof pagarCheckout>>

describe("pantalla de pago", () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.resetAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it("si ya se cobró y se perdió la respuesta, recupera el pedido una sola vez", async () => {
    intentoDePago(1, "4242")
    vi.mocked(obtenerCheckout).mockResolvedValue(checkout({ estado: "Pagado" }))
    vi.mocked(pagarCheckout).mockResolvedValue(pedido)

    abrirPago()

    expect(await screen.findByText("Pedido abierto")).toBeTruthy()
    expect(pagarCheckout).toHaveBeenCalledTimes(1)
  })

  it("si no logra recuperarlo, lo dice en vez de quedarse cargando", async () => {
    intentoDePago(1, "4242")
    vi.mocked(obtenerCheckout).mockResolvedValue(checkout({ estado: "Pagado" }))
    vi.mocked(pagarCheckout).mockRejectedValue(new Error("sin red"))

    abrirPago()

    expect(await screen.findByText("Tu pago ya se registró")).toBeTruthy()
  })

  it("un pago en curso no se pierde aunque el contador llegue a cero", async () => {
    vi.mocked(obtenerCheckout).mockResolvedValue(
      checkout({ segundosRestantes: 1 })
    )
    let responder: (valor: typeof pedido) => void = () => {}
    vi.mocked(pagarCheckout).mockReturnValue(
      new Promise((resolver) => {
        responder = resolver
      })
    )
    abrirPago()
    const campo = await screen.findByLabelText(
      "Últimos 4 dígitos de la tarjeta"
    )
    fireEvent.change(campo, { target: { value: "4242" } })
    fireEvent.click(screen.getByRole("button", { name: /^Pagar/ }))
    await waitFor(() => expect(pagarCheckout).toHaveBeenCalled())

    await new Promise((listo) => setTimeout(listo, 1300))

    expect(screen.queryByText("Tu reserva venció")).toBeNull()
    responder(pedido)
    expect(await screen.findByText("Pedido abierto")).toBeTruthy()
  })

  it("al llegar a cero pregunta al servidor antes de dar la reserva por vencida", async () => {
    intentoDePago(1, "4242")
    const inicio = Date.now()
    // Por tiempo y no por número de llamada: StrictMode ya provoca una segunda lectura al montar.
    vi.mocked(obtenerCheckout).mockImplementation(() =>
      Promise.resolve(
        checkout(
          Date.now() - inicio > 800
            ? { estado: "Pagado" }
            : { segundosRestantes: 1 }
        )
      )
    )
    vi.mocked(pagarCheckout).mockResolvedValue(pedido)

    abrirPago()

    expect(
      await screen.findByText("Pedido abierto", {}, { timeout: 3000 })
    ).toBeTruthy()
  })

  it("con un cobro en duda y sin respuesta del servidor no afirma que venció", async () => {
    intentoDePago(1, "4242")
    vi.mocked(obtenerCheckout).mockResolvedValue(
      checkout({ segundosRestantes: 1 })
    )

    abrirPago()

    expect(
      await screen.findByText(
        "Revisa tus pedidos antes de volver a pagar",
        {},
        { timeout: 3000 }
      )
    ).toBeTruthy()
    expect(screen.queryByText("Tu reserva venció")).toBeNull()
  })

  it.each([
    ["Cancelado", "Este pago se canceló"],
    ["Vencido", "Tu reserva venció"],
  ])("un pago %s deja de estar en duda", async (estado, titulo) => {
    vi.mocked(obtenerCheckout).mockResolvedValue(
      checkout({ estado: estado as Checkout["estado"] })
    )
    intentoDePago(1, "4242")

    abrirPago()

    await screen.findByText(titulo)
    await waitFor(() => expect(leerIntento(1)).toBeNull())
  })
})
