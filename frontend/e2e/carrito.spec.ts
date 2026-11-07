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
async function productoConExistencia(
  page: Page,
  cumple: (variante: Variante) => boolean = () => true
) {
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
    if (variante && variante.existenciaDisponible >= 5 && cumple(variante)) {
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

    await page
      .getByRole("button", { name: `Una unidad más de ${producto.nombre}` })
      .click()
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
    await expect(page.getByText("Ya tienes en tu carrito")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Agregar al carrito" })
    ).toBeHidden()
  })

  test("RF-04: el selector descuenta lo que ya está en el carrito", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)
    await sembrarCarrito(
      page,
      variante.idVariante,
      variante.existenciaDisponible - 1
    )

    await page.goto(`/productos/${producto.idProducto}`)

    await expect(
      page.getByRole("button", { name: "Agregar al carrito" })
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeDisabled()
  })

  test("RF-04: si otro compró antes, el rechazo actualiza la existencia", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)
    await page.goto(`/productos/${producto.idProducto}`)
    await page.getByRole("button", { name: "Una unidad más" }).click()
    await page.getByRole("button", { name: "Una unidad más" }).click()

    await page.route("**/api/carrito/items", (ruta) =>
      ruta.fulfill({
        status: 422,
        json: {
          error: {
            code: "EXISTENCIA_INSUFICIENTE",
            message: "Solo hay 2 disponibles",
          },
        },
      })
    )
    await page.route(
      `**/api/catalogo/productos/${producto.idProducto}`,
      async (ruta) => {
        const original = await ruta.fetch()
        const cuerpo = (await original.json()) as { producto: Producto }
        for (const v of cuerpo.producto.variantes) {
          if (v.idVariante === variante.idVariante) v.existenciaDisponible = 2
        }
        await ruta.fulfill({ response: original, json: cuerpo })
      }
    )
    await page.getByRole("button", { name: "Agregar al carrito" }).click()

    await expect(
      page.getByText("No se pudo actualizar el carrito")
    ).toBeVisible()
    await expect(page.getByRole("group", { name: /^Cantidad/ })).toContainText(
      "2"
    )
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeDisabled()
  })

  test("RF-04: sin conexión avisa y no deja el botón trabado", async ({
    page,
    context,
  }) => {
    const { producto } = await productoConExistencia(page)
    await page.goto(`/productos/${producto.idProducto}`)
    const agregar = page.getByRole("button", { name: "Agregar al carrito" })
    await expect(agregar).toBeVisible()

    await context.setOffline(true)
    await agregar.click()

    await expect(page.getByText("No hay conexión con la tienda")).toBeVisible()
    await expect(agregar).toBeEnabled()
  })

  test("RF-04: una recarga fallida avisa que los precios pueden estar viejos", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()
    await expect(lineas(page)).toHaveCount(1)
    // El foco se une a una lectura en curso: esa respondería bien y no habría falla.
    await page.waitForLoadState("networkidle")

    await page.route("**/api/carrito", (ruta) => ruta.fulfill({ status: 503 }))
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    )

    await expect(page.getByText("no están al día")).toBeVisible()
    await expect(lineas(page)).toHaveCount(1)

    await page.unroute("**/api/carrito")
    await page.getByRole("button", { name: "Reintentar" }).click()
    await expect(page.getByText("no están al día")).toBeHidden()
  })

  test("RF-04: mientras se vacía no se puede tocar ninguna línea", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()
    await expect(lineas(page)).toHaveCount(1)

    let soltar = () => {}
    const barrera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/carrito", async (ruta) => {
      if (ruta.request().method() === "DELETE") await barrera
      await ruta.fallback()
    })

    await page.getByRole("button", { name: "Vaciar carrito" }).click()
    await page.getByRole("button", { name: "Sí, vaciar" }).click()

    await expect(
      page.getByRole("button", { name: `Quitar ${producto.nombre}` })
    ).toBeDisabled()
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeDisabled()

    soltar()
    await expect(page.getByText("Tu carrito está vacío")).toBeVisible()
  })

  test("RF-04: el aviso de agregado sale aunque ya se haya ido de la página", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    let soltar = () => {}
    const barrera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/carrito/items", async (ruta) => {
      await barrera
      await ruta.fallback()
    })

    await page.goto(`/productos/${producto.idProducto}`)
    await page.getByRole("button", { name: "Agregar al carrito" }).click()
    await expect(
      page.getByRole("button", { name: "Una unidad más" })
    ).toBeDisabled()
    await page.getByRole("link", { name: "Volver al catálogo" }).click()
    await expect(page).toHaveURL(/\/productos(\?|$)/)

    soltar()
    await expect(page.getByText("Agregado al carrito")).toBeVisible()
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

const productoConTecnologia = async (page: Page) => {
  const lista = await page.request.get("/api/catalogo/productos?q=TEC-11")
  const { items } = (await lista.json()) as { items: { idProducto: number }[] }
  const respuesta = await page.request.get(
    `/api/catalogo/productos/${items[0].idProducto}`
  )
  return (await respuesta.json()) as { producto: Producto }
}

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

    test("RF-04: salir espera el cambio en curso y no deja nada como invitado", async ({
      page,
    }) => {
      const { producto } = await productoConExistencia(page)
      const cuenta = await crearCliente(page)
      await entrar(page, cuenta)
      await expect(miCuenta(page)).toBeVisible()
      await page.goto(`/productos/${producto.idProducto}`)
      await expect(miCuenta(page)).toBeVisible()

      let soltar = () => {}
      const barrera = new Promise<void>((resolver) => {
        soltar = resolver
      })
      await page.route("**/api/carrito/items", async (ruta) => {
        await barrera
        await ruta.fallback()
      })
      await page.getByRole("button", { name: "Agregar al carrito" }).click()
      await miCuenta(page).click()
      await page.getByRole("button", { name: "Cerrar sesión" }).click()
      await expect(miCuenta(page)).toBeVisible()

      soltar()
      await expect(miCuenta(page)).toBeHidden()
      expect(await tokenGuardado(page)).toBeNull()

      await entrar(page, cuenta)
      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 1 artículo"
      )
    })

    test("RF-04: si la fusión sigue pendiente, agregar no la esconde", async ({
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

      await page.goto(`/productos/${producto.idProducto}`)
      await page.getByRole("button", { name: "Agregar al carrito" }).click()
      await expect(page.getByText("Agregado al carrito")).toBeVisible()
      await enlaceCarrito(page).click()

      await expect(page.getByText("no están al día")).toBeVisible()

      await page.unroute("**/api/carrito/fusionar")
      await page.getByRole("button", { name: "Reintentar" }).click()

      await expect(enlaceCarrito(page)).toHaveAccessibleName(
        "Carrito, 2 artículos"
      )
      expect(await tokenGuardado(page)).toBeNull()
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

/** Cliente nuevo en `/carrito` con el producto indicado. */
async function clienteConProducto(page: Page, producto: Producto) {
  const cuenta = await crearCliente(page)
  await entrar(page, cuenta)
  await expect(miCuenta(page)).toBeVisible()
  await agregarDesdeDetalle(page, producto)
  await enlaceCarrito(page).click()
  await expect(lineas(page)).toHaveCount(1)
}

const campoCupon = (page: Page) => page.getByLabel("Código de cupón")

async function aplicarCupon(page: Page, codigo: string) {
  await campoCupon(page).fill(codigo)
  await page.getByRole("button", { name: "Aplicar" }).click()
}

const centavos = (monto: number) => Math.round(monto * 100) / 100

test.describe("RF-05 cupón", { tag: "@carrito" }, () => {
  test("RF-05: aplicar y quitar cambia el total que calcula el API", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(page)
    const descuento = centavos(variante.precio * 0.1)
    await clienteConProducto(page, producto)

    await aplicarCupon(page, "bienvenida10")

    await expect(page.getByText("Cupón BIENVENIDA10")).toBeVisible()
    await expect(page.getByTestId("descuento")).toHaveText(
      `−${quetzales(descuento)}`
    )
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(centavos(variante.precio - descuento))
    )

    await page.reload()
    await expect(page.getByTestId("descuento")).toBeVisible()

    await page.getByRole("button", { name: "Quitar cupón" }).click()

    await expect(page.getByTestId("descuento")).toBeHidden()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio)
    )
    await expect(campoCupon(page)).toBeVisible()
  })

  test("RF-05: pide el código antes de enviar", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await clienteConProducto(page, producto)

    await page.getByRole("button", { name: "Aplicar" }).click()

    await expect(page.getByText("Escribe el código del cupón")).toBeVisible()
  })

  test("RF-05: un cupón que no existe se explica en el campo", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await clienteConProducto(page, producto)

    await aplicarCupon(page, "NOEXISTE")

    await expect(page.getByText("El cupón no existe")).toBeVisible()
    await expect(campoCupon(page)).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByTestId("descuento")).toBeHidden()
    await expect(
      page.getByText("No se pudo actualizar el carrito")
    ).toBeHidden()
  })

  test("RF-05: un cupón vencido dice cuándo venció", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await clienteConProducto(page, producto)

    await aplicarCupon(page, "VENCIDO5")

    await expect(page.getByText("El cupón venció")).toBeVisible()
  })

  test("RF-05: un cupón de otra categoría dice a cuál aplica", async ({
    page,
  }) => {
    const { producto } = await productoConTecnologia(page)
    await clienteConProducto(page, producto)

    await aplicarCupon(page, "ROPA20")

    await expect(page.getByText("solo aplica a productos")).toBeVisible()
  })

  test("RF-05: si el carrito baja del mínimo el cupón queda sin descuento", async ({
    page,
  }) => {
    const { producto, variante } = await productoConExistencia(
      page,
      (v) => v.precio < 300 && v.precio * 2 >= 300
    )
    await clienteConProducto(page, producto)
    await page.getByRole("button", { name: "Una unidad más" }).click()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(centavos(variante.precio * 2))
    )

    await aplicarCupon(page, "AHORRA50")
    await expect(page.getByTestId("descuento")).toHaveText("−Q50.00")

    await page.getByRole("button", { name: "Una unidad menos" }).click()

    await expect(page.getByText("no llega al mínimo")).toBeVisible()
    await expect(page.getByTestId("descuento")).toBeHidden()
    await expect(page.getByTestId("total")).toHaveText(
      quetzales(variante.precio)
    )
    await expect(
      page.getByRole("button", { name: "Quitar cupón" })
    ).toBeVisible()
  })

  test("RF-05: el invitado entra y vuelve a su carrito para usar el cupón", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    const cuenta = await crearCliente(page)
    await agregarDesdeDetalle(page, producto)
    await enlaceCarrito(page).click()
    await expect(campoCupon(page)).toBeHidden()

    await page.getByRole("link", { name: "Inicia sesión" }).click()
    await page.getByLabel("Correo").fill(cuenta.correo)
    await page.getByLabel("Contraseña").fill(cuenta.contrasena)
    await page.getByRole("button", { name: "Entrar" }).click()

    await expect(page).toHaveURL("/carrito")
    await expect(lineas(page)).toContainText(producto.nombre)
    await expect(campoCupon(page)).toBeVisible()
  })
})
