import { expect, test, type Page } from "@playwright/test"

import { correoNuevo, crearCliente, entrar, OPERADOR } from "./ayudas"

const CLAVE_TOKEN = "shopcart-carrito-token"

interface Variante {
  idVariante: number
  precio: number
  disponible: boolean
  existenciaDisponible: number
}

interface Producto {
  idProducto: number
  nombre: string
  variantes: Variante[]
}

const quetzales = (monto: number) =>
  `Q${monto.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

/** Producto cuya variante elegida por defecto admite varias unidades. */
async function productoConExistencia(page: Page) {
  const lista = await page.request.get("/api/catalogo/productos?pageSize=100")
  const { items } = (await lista.json()) as {
    items: { idProducto: number }[]
  }
  for (const { idProducto } of items) {
    const respuesta = await page.request.get(
      `/api/catalogo/productos/${idProducto}`
    )
    const { producto } = (await respuesta.json()) as { producto: Producto }
    const variante = producto.variantes.find((v) => v.disponible)
    if (variante && variante.existenciaDisponible >= 5) {
      return { producto, variante }
    }
  }
  throw new Error("Las semillas no tienen un producto con existencia")
}

const enlaceCarrito = (page: Page) =>
  page.getByRole("link", { name: /^Carrito/ })

const lineas = (page: Page) =>
  page
    .getByRole("list", { name: "Productos del carrito" })
    .getByRole("listitem")

async function agregarDesdeDetalle(page: Page, producto: Producto) {
  await page.goto(`/productos/${producto.idProducto}`)
  await page.getByRole("button", { name: "Agregar al carrito" }).click()
  await expect(enlaceCarrito(page)).toHaveAccessibleName("Carrito, 1 artículo")
}

/** Deja el carrito de invitado con las unidades indicadas, sin pasar por la pantalla. */
async function sembrarCarrito(
  page: Page,
  idVariante: number,
  cantidad: number
) {
  const respuesta = await page.request.post("/api/carrito/items", {
    data: { idVariante, cantidad },
  })
  const { carrito } = (await respuesta.json()) as {
    carrito: { tokenInvitado: string }
  }
  await page.addInitScript(
    ([clave, token]) => localStorage.setItem(clave, token),
    [CLAVE_TOKEN, carrito.tokenInvitado]
  )
}

const carritoFalso = (problema: string, existenciaDisponible: number) => ({
  carrito: {
    tokenInvitado: null,
    lineas: [
      {
        idVariante: 1,
        sku: "SKU-1",
        nombreProducto: "Producto de prueba",
        imagenUrl: null,
        atributos: { Talla: "M" },
        precioUnitario: 100,
        cantidad: 3,
        totalLinea: 300,
        existenciaDisponible,
        problema,
      },
    ],
    cupon: null,
    resumen: {
      cantidadArticulos: 3,
      subtotal: 300,
      descuento: 0,
      total: 300,
    },
  },
})

test.describe("RF-04 carrito", { tag: "@carrito" }, () => {
  test("RF-04: el carrito vacío lleva al catálogo", async ({ page }) => {
    await page.goto("/carrito")

    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
    await page.getByRole("link", { name: "Ver productos" }).click()
    await expect(page).toHaveURL("/productos")
  })

  test("RF-04: un invitado agrega y el carrito sobrevive a recargar", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)

    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()

    await expect(lineas(page)).toHaveCount(1)
    await expect(lineas(page)).toContainText(producto.nombre)
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio)
    )

    await page.reload()
    await expect(lineas(page)).toHaveCount(1)
    await expect(enlaceCarrito(page)).toHaveAccessibleName(
      "Carrito, 1 artículo"
    )
  })

  test("RF-04: elige cuántas unidades agregar", async ({ page }) => {
    const { producto, variante } = await productoConExistencia(page)

    await page.goto(`/productos/${producto.idProducto}`)
    await page.getByRole("button", { name: "Una unidad más" }).click()
    await page.getByRole("button", { name: "Agregar al carrito" }).click()
    await expect(enlaceCarrito(page)).toHaveAccessibleName(
      "Carrito, 2 artículos"
    )

    await enlaceCarrito(page).click()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio * 2)
    )
  })

  test("RF-04: doble clic en agregar suma una sola vez", async ({ page }) => {
    const { producto } = await productoConExistencia(page)

    await page.goto(`/productos/${producto.idProducto}`)
    await page.getByRole("button", { name: "Agregar al carrito" }).dblclick()

    await expect(enlaceCarrito(page)).toHaveAccessibleName(
      "Carrito, 1 artículo"
    )
    await page.waitForLoadState("networkidle")
    await expect(enlaceCarrito(page)).toHaveAccessibleName(
      "Carrito, 1 artículo"
    )
  })

  test("RF-04: cambiar la cantidad recalcula el total con el API", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()

    const menos = page.getByRole("button", { name: "Una unidad menos" })
    await expect(menos).toBeDisabled()

    await page.getByRole("button", { name: "Una unidad más" }).click()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio * 2)
    )

    await menos.click()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio)
    )
  })

  test("RF-04: no deja pasar de la existencia disponible", async ({ page }) => {
    const { producto, variante } = await productoConExistencia(page)
    await sembrarCarrito(
      page,
      variante.idVariante,
      variante.existenciaDisponible
    )

    await page.goto("/carrito")
    await expect(lineas(page)).toHaveCount(1)
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeDisabled()

    await page.goto(`/productos/${producto.idProducto}`)
    await page.getByRole("button", { name: "Agregar al carrito" }).click()
    await expect(
      page.getByText("No se pudo actualizar el carrito")
    ).toBeVisible()
  })

  test("RF-04: quitar el único producto deja el carrito vacío", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()

    await page
      .getByRole("button", { name: `Quitar ${producto.nombre}` })
      .dblclick()

    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
    await expect(enlaceCarrito(page)).toHaveAccessibleName("Carrito")
    await expect(
      page.getByText("No se pudo actualizar el carrito")
    ).toBeHidden()
  })

  test("RF-04: vaciar pide confirmación", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()

    await page.getByRole("button", { name: "Vaciar carrito" }).click()
    await page.getByRole("button", { name: "Cancelar" }).click()
    await expect(lineas(page)).toHaveCount(1)

    await page.getByRole("button", { name: "Vaciar carrito" }).click()
    await page.getByRole("button", { name: "Sí, vaciar" }).click()
    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
  })

  test("RF-04: una línea que ya no se vende solo se puede quitar", async ({
    page,
  }) => {
    await page.route("**/api/carrito", (ruta) =>
      ruta.fulfill({ json: carritoFalso("NO_DISPONIBLE", 0) })
    )

    await page.goto("/carrito")

    await expect(lineas(page)).toContainText("Ya no está a la venta")
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeHidden()
    await expect(
      page.getByRole("button", { name: "Quitar Producto de prueba" })
    ).toBeVisible()
  })

  test("RF-04: si quedan menos unidades ofrece ajustar", async ({ page }) => {
    await page.route("**/api/carrito", (ruta) =>
      ruta.fulfill({ json: carritoFalso("EXISTENCIA_INSUFICIENTE", 2) })
    )
    let cuerpo: unknown
    await page.route("**/api/carrito/items/1", async (ruta) => {
      cuerpo = ruta.request().postDataJSON()
      await ruta.fulfill({ json: carritoFalso("", 2) })
    })

    await page.goto("/carrito")
    await expect(lineas(page)).toContainText("Solo quedan 2")
    await page.getByRole("button", { name: "Ajustar a 2" }).click()

    await expect.poll(() => cuerpo).toEqual({ cantidad: 2 })
  })

  test("RF-04: un error al cargar deja reintentar", async ({ page }) => {
    await page.route("**/api/carrito", (ruta) => ruta.fulfill({ status: 503 }))

    await page.goto("/carrito")
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/carrito")
    await page.getByRole("button", { name: "Reintentar" }).click()
    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
  })

  test("RF-04: un cambio rechazado avisa y deja el carrito real", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()
    await expect(lineas(page)).toHaveCount(1)

    await page.route("**/api/carrito/items/*", (ruta) =>
      ruta.fulfill({ status: 503 })
    )
    await page.getByRole("button", { name: "Una unidad más" }).click()

    await expect(
      page.getByText("No se pudo actualizar el carrito")
    ).toBeVisible()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio)
    )
  })

  test("RF-04: el personal interno no tiene carrito", async ({ page }) => {
    const { producto } = await productoConExistencia(page)

    await entrar(page, OPERADOR)
    await expect(page).toHaveURL("/panel/pedidos")

    await page.goto(`/productos/${producto.idProducto}`)
    await expect(page.getByTestId("precio")).toBeVisible()
    await expect(enlaceCarrito(page)).toBeHidden()
    await expect(
      page.getByRole("button", { name: "Agregar al carrito" })
    ).toBeHidden()

    await page.goto("/carrito")
    await expect(page.getByText("No tienes permiso")).toBeVisible()
  })

  test("RF-04: a 390 px no hay desborde horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { producto } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()
    await expect(lineas(page)).toHaveCount(1)

    const desborde = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
    expect(desborde).toBeLessThanOrEqual(0)
  })
})

const miCuenta = (page: Page) => page.getByRole("link", { name: "Mi cuenta" })

const tokenGuardado = (page: Page) =>
  page.evaluate((clave) => localStorage.getItem(clave), CLAVE_TOKEN)

test.describe(
  "RF-04 fusión al entrar",
  { tag: ["@carrito", "@sesion"] },
  () => {
    test("RF-04: lo agregado como invitado pasa a la cuenta al entrar", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await agregarDesdeDetalle(page, producto)

      await entrar(page, cuenta)

      await expect(miCuenta(page)).toBeVisible()
      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )
      await expect.poll(() => tokenGuardado(page)).toBeNull()

      await page.goto("/carrito")
      await expect(lineas(page)).toContainText(producto.nombre)
    })

    test("RF-04: se suma a lo que la cuenta ya tenía", async ({ page }) => {
      const { producto, variante } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await entrar(page, cuenta)
      await expect(miCuenta(page)).toBeVisible()
      await agregarDesdeDetalle(page, producto)
      await miCuenta(page).click()
      await page.getByRole("button", { name: "Cerrar sesión" }).click()
      await expect(miCuenta(page)).toBeHidden()

      await agregarDesdeDetalle(page, producto)
      await entrar(page, cuenta)

      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 2 artículos"
      )
      await page.goto("/carrito")
      await expect(page.getByTestId("total")).toHaveText(
        quetzales(variante.precio * 2)
      )
    })

    test("RF-04: una cuenta recién creada también recibe el carrito", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      await agregarDesdeDetalle(page, producto)

      await page.goto("/registro")
      await page.getByLabel("Nombres").fill("Prueba")
      await page.getByLabel("Apellidos").fill("Registro")
      await page.getByLabel("Correo").fill(correoNuevo())
      await page.getByLabel("Contraseña").fill("Segura1234")
      await page.getByRole("button", { name: "Crear cuenta" }).click()

      await expect(miCuenta(page)).toBeVisible()
      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )
      await expect.poll(() => tokenGuardado(page)).toBeNull()
    })

    test("RF-04: si la fusión falla no se pierde: se completa al recargar", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await agregarDesdeDetalle(page, producto)
      await page.route("**/api/carrito/fusionar", (ruta) =>
        ruta.fulfill({ status: 503 })
      )

      await entrar(page, cuenta)
      await expect(miCuenta(page)).toBeVisible()
      await page.goto("/carrito")
      await expect(page.getByText("No se pudo cargar")).toBeVisible()
      expect(await tokenGuardado(page)).not.toBeNull()

      await page.unroute("**/api/carrito/fusionar")
      await page.reload()

      await expect(lineas(page)).toContainText(producto.nombre)
      expect(await tokenGuardado(page)).toBeNull()
    })

    test("RF-04: reintentar desde el aviso también completa la fusión", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await agregarDesdeDetalle(page, producto)
      await page.route("**/api/carrito/fusionar", (ruta) =>
        ruta.fulfill({ status: 503 })
      )
      await entrar(page, cuenta)
      await expect(miCuenta(page)).toBeVisible()
      await page.goto("/carrito")
      await expect(page.getByText("No se pudo cargar")).toBeVisible()

      await page.unroute("**/api/carrito/fusionar")
      await page.getByRole("button", { name: "Reintentar" }).click()

      await expect(lineas(page)).toContainText(producto.nombre)
    })

    test("RF-04: otra pestaña abierta no duplica la fusión", async ({
      page,
      context,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await agregarDesdeDetalle(page, producto)
      const otra = await context.newPage()
      await otra.goto("/carrito")
      await expect(lineas(otra)).toHaveCount(1)

      await entrar(page, cuenta)

      await expect(miCuenta(otra)).toBeVisible()
      await expect(enlaceCarrito(otra)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )
      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )
    })

    test("RF-04: al salir no queda a la vista el carrito de la cuenta", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await agregarDesdeDetalle(page, producto)
      await entrar(page, cuenta)
      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )

      await miCuenta(page).click()
      await page.getByRole("button", { name: "Cerrar sesión" }).click()

      await expect(miCuenta(page)).toBeHidden()
      await expect(enlaceCarrito(page)).toHaveAccessibleName("Carrito")
      await page.goto("/carrito")
      await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
    })

    test("RF-04: el personal interno no fusiona y el invitado conserva su carrito", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      await agregarDesdeDetalle(page, producto)
      const fusiones: string[] = []
      page.on("request", (peticion) => {
        if (peticion.url().endsWith("/carrito/fusionar")) {
          fusiones.push(peticion.url())
        }
      })

      await entrar(page, OPERADOR)
      await expect(page).toHaveURL("/panel/pedidos")
      await page.goto("/")
      await expect(page.getByRole("link", { name: "Panel" })).toBeVisible()

      expect(fusiones).toEqual([])
      expect(await tokenGuardado(page)).not.toBeNull()
    })
  }
)
