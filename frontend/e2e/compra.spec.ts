import { expect, test, type Page } from "@playwright/test"

import {
  agregarDesdeDetalle,
  crearCliente,
  enlaceCarrito,
  entrar,
  lineas,
  OPERADOR,
  productoConExistencia,
  type Producto,
} from "./ayudas"

const etiqueta = { tag: "@compra" }

const miCuenta = (page: Page) => page.getByRole("link", { name: "Mi cuenta" })

async function nuevoCliente(page: Page) {
  const cuenta = await crearCliente(page)
  await entrar(page, cuenta)
  await expect(miCuenta(page)).toBeVisible()
  return cuenta
}

async function llenarDireccion(page: Page, nombre = "Ana Pérez") {
  await page.getByLabel("Nombre de quien recibe").fill(nombre)
  await page.getByLabel("Teléfono").fill("55551234")
  await page.getByLabel("Calle y número").fill("6a avenida 1-23")
  await page.getByLabel("Municipio").fill("Guatemala")
  await page.getByLabel("Departamento").fill("Guatemala")
  await page.getByRole("button", { name: "Guardar dirección" }).click()
}

const direcciones = (page: Page) =>
  page.getByRole("list", { name: "Mis direcciones" }).getByRole("listitem")

async function crearDireccion(page: Page, nombre?: string) {
  await page.goto("/direcciones")
  await page.getByRole("button", { name: "Agregar dirección" }).click()
  await llenarDireccion(page, nombre)
  await expect(direcciones(page).first()).toBeVisible()
}

async function clienteListoParaPagar(page: Page, producto: Producto) {
  await nuevoCliente(page)
  await crearDireccion(page)
  await agregarDesdeDetalle(page, producto)
  await enlaceCarrito(page).click()
  await expect(lineas(page)).toHaveCount(1)
}

test.describe("direcciones", etiqueta, () => {
  test("RF-06: crear, editar y eliminar una dirección", async ({ page }) => {
    await nuevoCliente(page)

    await page.goto("/direcciones")
    await expect(page.getByText("Aún no tienes direcciones")).toBeVisible()

    await page.getByRole("button", { name: "Agregar dirección" }).click()
    await llenarDireccion(page)
    await expect(direcciones(page)).toHaveCount(1)
    await expect(direcciones(page)).toContainText("Ana Pérez")

    await page.getByRole("button", { name: "Editar Ana Pérez" }).click()
    await page.getByLabel("Nombre de quien recibe").fill("Luis Gómez")
    await page.getByRole("button", { name: "Guardar dirección" }).click()
    await expect(direcciones(page)).toContainText("Luis Gómez")

    await page.getByRole("button", { name: "Eliminar Luis Gómez" }).click()
    await page.getByRole("button", { name: "Cancelar" }).click()
    await expect(direcciones(page)).toHaveCount(1)

    await page.getByRole("button", { name: "Eliminar Luis Gómez" }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()
    await expect(page.getByText("Aún no tienes direcciones")).toBeVisible()
  })

  test("RF-06: el formulario explica lo que falta", async ({ page }) => {
    await nuevoCliente(page)
    await page.goto("/direcciones")
    await page.getByRole("button", { name: "Agregar dirección" }).click()

    await page.getByLabel("Zona (opcional)").fill("30")
    await page.getByRole("button", { name: "Guardar dirección" }).click()

    await expect(page.getByText("Escribe quién recibe")).toBeVisible()
    await expect(page.getByText("Zona de 1 a 25")).toBeVisible()
  })

  test("RF-06: un error al cargar deja reintentar", async ({ page }) => {
    await nuevoCliente(page)
    await page.route("**/api/direcciones", (ruta) =>
      ruta.fulfill({ status: 503 })
    )

    await page.goto("/direcciones")
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/direcciones")
    await page.getByRole("button", { name: "Reintentar" }).click()
    await expect(page.getByText("Aún no tienes direcciones")).toBeVisible()
  })

  test("RF-06: Mi cuenta lleva a pedidos y direcciones", async ({ page }) => {
    await nuevoCliente(page)
    await miCuenta(page).click()

    await expect(page.getByRole("link", { name: "Mis pedidos" })).toBeVisible()
    await page.getByRole("link", { name: "Mis direcciones" }).click()
    await expect(page).toHaveURL("/direcciones")
  })

  test("RF-02: sin sesión pide entrar y al personal interno se lo niega", async ({
    page,
  }) => {
    await page.goto("/direcciones")
    await expect(page).toHaveURL("/entrar")

    await entrar(page, OPERADOR)
    await expect(page).toHaveURL("/panel/pedidos")
    await page.goto("/direcciones")
    await expect(page.getByText("No tienes permiso")).toBeVisible()
    await page.goto("/checkout")
    await expect(page.getByText("No tienes permiso")).toBeVisible()
  })
})

test.describe("inicio del pago", etiqueta, () => {
  test("RF-06: el invitado entra y sigue con su carrito", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    const cuenta = await crearCliente(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()

    await page.getByRole("link", { name: "Continuar al pago" }).click()
    await expect(page).toHaveURL("/entrar")
    await page.getByLabel("Correo").fill(cuenta.correo)
    await page.getByLabel("Contraseña").fill(cuenta.contrasena)
    await page.getByRole("button", { name: "Entrar" }).click()

    await expect(page).toHaveURL("/checkout")
    await expect(
      page.getByRole("heading", { name: "Dirección de entrega" })
    ).toBeVisible()
    await expect(enlaceCarrito(page)).toHaveAccessibleName(
      "Carrito, 1 artículo"
    )
  })

  test("RF-06: sin direcciones la crea ahí mismo y reserva", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await nuevoCliente(page)
    await agregarDesdeDetalle(page, producto)

    await page.goto("/checkout")
    await llenarDireccion(page)
    await page.getByRole("button", { name: "Reservar y pagar" }).click()

    await expect(page).toHaveURL(/\/checkout\/\d+$/)
  })

  test("RF-06: con varias direcciones reserva la elegida", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await clienteListoParaPagar(page, producto)
    await crearDireccion(page, "Luis Gómez")

    const lista = page.waitForResponse("**/api/direcciones")
    await page.goto("/checkout")
    const { items } = (await (await lista).json()) as {
      items: { idDireccion: number; nombreRecibe: string }[]
    }
    const elegida = items.find((d) => d.nombreRecibe === "Luis Gómez")
    await page.getByRole("radio", { name: /Luis Gómez/ }).click()

    const peticion = page.waitForRequest("**/api/checkout")
    await page.getByRole("button", { name: "Reservar y pagar" }).click()

    expect((await peticion).postDataJSON()).toEqual({
      idDireccion: elegida?.idDireccion,
    })
    await expect(page).toHaveURL(/\/checkout\/\d+$/)
  })

  test("RF-06: doble clic reserva una sola vez", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await clienteListoParaPagar(page, producto)
    let reservas = 0
    page.on("request", (peticion) => {
      if (
        peticion.method() === "POST" &&
        peticion.url().endsWith("/api/checkout")
      ) {
        reservas += 1
      }
    })

    await page.goto("/checkout")
    await page.getByRole("button", { name: "Reservar y pagar" }).dblclick()

    await expect(page).toHaveURL(/\/checkout\/\d+$/)
    expect(reservas).toBe(1)
  })

  test("RF-06: con el carrito vacío no hay nada que pagar", async ({
    page,
  }) => {
    await nuevoCliente(page)

    await page.goto("/checkout")

    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Reservar y pagar" })
    ).toBeHidden()
  })

  test("RF-06: un rechazo al reservar explica qué pasó y vuelve al carrito", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await clienteListoParaPagar(page, producto)
    await page.route("**/api/checkout", (ruta) =>
      ruta.fulfill({
        status: 422,
        json: {
          error: {
            code: "EXISTENCIA_INSUFICIENTE",
            message: "Solo hay 1 disponible",
          },
        },
      })
    )

    await page.goto("/checkout")
    await page.getByRole("button", { name: "Reservar y pagar" }).click()

    await expect(page.getByRole("alert")).toContainText("Solo hay 1 disponible")
    await page.getByRole("link", { name: "Volver al carrito" }).click()
    await expect(lineas(page)).toHaveCount(1)
  })

  test("RF-06: lo que ya no se vende bloquea continuar", async ({ page }) => {
    await page.route("**/api/carrito", (ruta) =>
      ruta.fulfill({
        json: {
          carrito: {
            tokenInvitado: null,
            lineas: [
              {
                idVariante: 1,
                sku: "SKU-1",
                nombreProducto: "Producto de prueba",
                imagenUrl: null,
                atributos: {},
                precioUnitario: 100,
                cantidad: 1,
                totalLinea: 100,
                existenciaDisponible: 0,
                problema: "NO_DISPONIBLE",
              },
            ],
            cupon: null,
            resumen: {
              cantidadArticulos: 1,
              subtotal: 0,
              descuento: 0,
              total: 0,
            },
          },
        },
      })
    )

    await page.goto("/carrito")

    await expect(
      page.getByText("Quita lo que ya no está a la venta")
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Continuar al pago" })
    ).toBeHidden()
  })

  test("RF-06: volver al carrito libera la reserva propia", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(
      page,
      () => true,
      { desdeElFinal: true }
    )
    await clienteListoParaPagar(page, producto)
    const mas = page.getByRole("button", { name: "Una unidad más" })
    for (let i = 1; i < variante.existenciaDisponible; i += 1) {
      await expect(mas).toBeEnabled()
      await mas.click()
    }
    await expect(mas).toBeDisabled()

    await page.goto("/checkout")
    await page.getByRole("button", { name: "Reservar y pagar" }).click()
    await expect(page).toHaveURL(/\/checkout\/\d+$/)

    await page.goBack()
    await page.goto("/carrito")

    await expect(lineas(page)).toHaveCount(1)
    await expect(page.getByText("Solo quedan")).toBeHidden()
    await expect(page.getByText("Se agotó")).toBeHidden()
    await expect(
      page.getByRole("link", { name: "Continuar al pago" })
    ).toBeVisible()
  })

  test("RF-06: a 390 px no hay desborde al elegir dirección", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { producto } = await productoConExistencia(page)
    await clienteListoParaPagar(page, producto)

    await page.goto("/checkout")
    await expect(
      page.getByRole("button", { name: "Reservar y pagar" })
    ).toBeVisible()

    const desborde = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
    expect(desborde).toBeLessThanOrEqual(0)
  })
})
