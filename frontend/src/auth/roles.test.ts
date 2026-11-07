import { describe, expect, it } from "vitest"

import { destinoTrasEntrar, opcionesPara, rutaInicial } from "./roles"

describe("destino al iniciar sesión", () => {
  it("sin destino guardado va al inicio del rol", () => {
    expect(destinoTrasEntrar("ADMIN")).toBe("/panel")
    expect(destinoTrasEntrar("OPERADOR")).toBe("/panel/pedidos")
    expect(destinoTrasEntrar("CLIENTE")).toBe("/")
  })

  it("respeta el destino si el rol puede abrirlo", () => {
    expect(destinoTrasEntrar("CLIENTE", "/cuenta?x=1")).toBe("/cuenta?x=1")
    expect(destinoTrasEntrar("OPERADOR", "/panel/inventario")).toBe(
      "/panel/inventario"
    )
  })

  it("el personal interno no vuelve a una pantalla de compra", () => {
    expect(destinoTrasEntrar("CLIENTE", "/carrito")).toBe("/carrito")
    expect(destinoTrasEntrar("OPERADOR", "/carrito")).toBe(
      rutaInicial("OPERADOR")
    )
    expect(destinoTrasEntrar("ADMIN", "/carrito")).toBe(rutaInicial("ADMIN"))
    expect(destinoTrasEntrar("OPERADOR", "/checkout")).toBe(
      rutaInicial("OPERADOR")
    )
    expect(destinoTrasEntrar("ADMIN", "/mis-pedidos/3")).toBe(
      rutaInicial("ADMIN")
    )
    expect(destinoTrasEntrar("CLIENTE", "/checkout/3")).toBe("/checkout/3")
  })

  it("ignora un destino del panel que el rol no puede abrir", () => {
    expect(destinoTrasEntrar("CLIENTE", "/panel/usuarios")).toBe("/")
    expect(destinoTrasEntrar("OPERADOR", "/panel/usuarios")).toBe(
      rutaInicial("OPERADOR")
    )
  })
})

describe("destino dentro de una pantalla del panel", () => {
  it("respeta la subruta si el rol puede abrir esa pantalla", () => {
    expect(destinoTrasEntrar("ADMIN", "/panel/productos/5")).toBe(
      "/panel/productos/5"
    )
  })

  it("no la respeta si el rol no puede", () => {
    expect(destinoTrasEntrar("OPERADOR", "/panel/productos/5")).toBe(
      "/panel/pedidos"
    )
  })

  it("el operador vuelve al kardex que estaba viendo", () => {
    expect(destinoTrasEntrar("OPERADOR", "/panel/inventario/5?page=2")).toBe(
      "/panel/inventario/5?page=2"
    )
  })

  it("regresa al detalle de un pedido", () => {
    expect(destinoTrasEntrar("OPERADOR", "/panel/pedidos/5")).toBe(
      "/panel/pedidos/5"
    )
  })

  it("una subruta que no existe vuelve al inicio del rol", () => {
    expect(destinoTrasEntrar("ADMIN", "/panel/categorias/5")).toBe("/panel")
    expect(destinoTrasEntrar("ADMIN", "/panel/categorias/1")).toBe("/panel")
  })
})

describe("opciones del panel", () => {
  it("categorías es solo del administrador", () => {
    const rutas = (rol: "ADMIN" | "OPERADOR") =>
      opcionesPara(rol).map((opcion) => opcion.ruta)

    expect(rutas("ADMIN")).toContain("/panel/categorias")
    expect(rutas("OPERADOR")).not.toContain("/panel/categorias")
  })
})
