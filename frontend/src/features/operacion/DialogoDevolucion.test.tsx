import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { LineaPedido } from "@/api/pedidos"

import { DialogoDevolucion } from "./DialogoDevolucion"

const linea = (idPedidoDetalle: number, nombreProducto: string) =>
  ({
    idPedidoDetalle,
    nombreProducto,
    descripcionVariante: "Talla M",
    cantidad: 2,
    cantidadDevuelta: 0,
  }) as LineaPedido

afterEach(cleanup)

describe("diálogo de devolución", () => {
  it("el aviso de unidades se va al escribir en cualquier línea", async () => {
    render(
      <DialogoDevolucion
        numeroPedido="SC-1"
        abierto
        lineas={[linea(1, "Camisa"), linea(2, "Pantalón")]}
        ocupado={false}
        alCerrar={vi.fn()}
        alGuardar={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Guardar devolución" }))
    await screen.findByText("Indica al menos una unidad")
    // El aviso es de todo el pedido: ninguna línea queda marcada como inválida.
    expect(
      screen.getByLabelText(/Unidades de Camisa/).getAttribute("aria-invalid")
    ).not.toBe("true")

    fireEvent.change(screen.getByLabelText(/Unidades de Pantalón/), {
      target: { value: "1" },
    })

    await waitFor(() =>
      expect(screen.queryByText("Indica al menos una unidad")).toBeNull()
    )
  })
})
