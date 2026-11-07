import { expect, type Page } from "@playwright/test"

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

export interface Variante {
  idVariante: number
  precio: number
  disponible: boolean
  existenciaDisponible: number
}

export interface Producto {
  idProducto: number
  nombre: string
  variantes: Variante[]
}

export const quetzales = (monto: number) =>
  `Q${monto.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

/** Producto cuya variante elegida por defecto admite varias unidades. */
export async function productoConExistencia(
  page: Page,
  cumple: (variante: Variante) => boolean = () => true,
  { desdeElFinal = false } = {}
) {
  const lista = await page.request.get("/api/catalogo/productos?pageSize=100")
  const { items } = (await lista.json()) as {
    items: { idProducto: number }[]
  }
  for (const { idProducto } of desdeElFinal ? items.reverse() : items) {
    const respuesta = await page.request.get(
      `/api/catalogo/productos/${idProducto}`
    )
    const { producto } = (await respuesta.json()) as { producto: Producto }
    const variante = producto.variantes.find((v) => v.disponible)
    if (variante && variante.existenciaDisponible >= 5 && cumple(variante)) {
      return { producto, variante }
    }
  }
  throw new Error("Las semillas no tienen un producto con existencia")
}

export const enlaceCarrito = (page: Page) =>
  page.getByRole("link", { name: /^Carrito/ })

export const lineas = (page: Page) =>
  page
    .getByRole("list", { name: "Productos del carrito" })
    .getByRole("listitem")

export async function agregarDesdeDetalle(page: Page, producto: Producto) {
  await page.goto(`/productos/${producto.idProducto}`)
  await page.getByRole("button", { name: "Agregar al carrito" }).click()
  await expect(enlaceCarrito(page)).toHaveAccessibleName("Carrito, 1 artículo")
}
