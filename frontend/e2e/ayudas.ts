import type { Page } from "@playwright/test"

export const CLIENTE = {
  correo: "cliente1@shopcart.gt",
  contrasena: "Cliente1234",
}
export const OPERADOR = {
  correo: "operador@shopcart.gt",
  contrasena: "Operador1234",
}
export const ADMIN = { correo: "admin@shopcart.gt", contrasena: "Admin1234" }

export async function entrar(page: Page, cuenta: typeof CLIENTE) {
  await page.goto("/entrar")
  await page.getByLabel("Correo").fill(cuenta.correo)
  await page.getByLabel("Contraseña").fill(cuenta.contrasena)
  await page.getByRole("button", { name: "Entrar" }).click()
}

export const correoNuevo = () =>
  `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.gt`

/** Cuenta propia de la prueba: su carrito no choca con el de ninguna otra. */
export async function crearCliente(page: Page) {
  const cuenta = { correo: correoNuevo(), contrasena: "Segura1234" }
  await page.request.post("/api/auth/registro", {
    data: { ...cuenta, nombres: "Prueba", apellidos: "Carrito" },
  })
  return cuenta
}
