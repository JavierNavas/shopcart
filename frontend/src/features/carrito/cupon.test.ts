import { describe, expect, it } from "vitest"

import { esquemaCupon, mensajeProblemaCupon } from "./cupon"

describe("mensajeProblemaCupon", () => {
  it.each([
    ["CUPON_INVALIDO", "ya no está activo"],
    ["CUPON_NO_VIGENTE", "todavía no está vigente"],
    ["CUPON_VENCIDO", "venció"],
    ["CUPON_AGOTADO", "límite de usos"],
    ["CUPON_LIMITE_CLIENTE", "máximo de veces"],
    ["CUPON_MONTO_MINIMO", "mínimo"],
    ["CUPON_SIN_PRODUCTOS", "Ningún producto"],
  ])("explica %s", (codigo, texto) => {
    expect(mensajeProblemaCupon(codigo)).toContain(texto)
  })

  it("un código nuevo del API no deja el aviso en blanco", () => {
    expect(mensajeProblemaCupon("CUPON_DESCONOCIDO")).toBe(
      "Este cupón no aplica a tu carrito."
    )
  })
})

describe("esquemaCupon", () => {
  it("quita los espacios del código", () => {
    expect(esquemaCupon.parse({ codigo: "  AHORRA50 " }).codigo).toBe(
      "AHORRA50"
    )
  })

  it("avisa si está vacío o es demasiado largo", () => {
    const vacio = esquemaCupon.safeParse({ codigo: "   " })
    const largo = esquemaCupon.safeParse({ codigo: "A".repeat(31) })

    expect(vacio.error?.issues[0].message).toBe("Escribe el código del cupón")
    expect(largo.error?.issues[0].message).toBe("El código es demasiado largo")
  })
})
