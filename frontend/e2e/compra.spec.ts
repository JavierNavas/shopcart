import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

import {
  agregarDesdeDetalle,
  crearCliente,
  enlaceCarrito,
  entrar,
  lineas,
  OPERADOR,
  productoConExistencia,
  quetzales,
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

    await page.goto("/checkout")
    await page.getByRole("radio", { name: /Luis Gómez/ }).click()
    await page.getByRole("button", { name: "Reservar y pagar" }).click()

    await expect(page).toHaveURL(/\/checkout\/\d+$/)
    await expect(page.getByText("Luis Gómez")).toBeVisible()
    await expect(page.getByText("Ana Pérez")).toBeHidden()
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

  test("RF-06: volver al carrito conserva la reserva propia", async ({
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
    await page.getByRole("link", { name: "Continuar con mi reserva" }).click()
    await expect(page).toHaveURL(/\/checkout\/\d+$/)
    await expect(botonPagar(page)).toBeVisible()

    await page.goto("/carrito")
    await page.getByRole("button", { name: "Liberar reserva" }).click()
    await expect(
      page.getByRole("link", { name: "Continuar con mi reserva" })
    ).toBeHidden()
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

const botonPagar = (page: Page) => page.getByRole("button", { name: /^Pagar/ })
const campoTarjeta = (page: Page) =>
  page.getByLabel("Últimos 4 dígitos de la tarjeta")

async function hastaElPago(page: Page, producto: Producto) {
  await clienteListoParaPagar(page, producto)
  await page.goto("/checkout")
  await page.getByRole("button", { name: "Reservar y pagar" }).click()
  await expect(page).toHaveURL(/\/checkout\/\d+$/)
  await expect(botonPagar(page)).toBeVisible()
}

async function pagar(page: Page, digitos = "4242") {
  await campoTarjeta(page).fill(digitos)
  await botonPagar(page).click()
}

/** Anota la clave de cada intento de pago; cortar simula "se cobró pero se perdió la respuesta". */
async function vigilarPagos(page: Page, { perderLaPrimera = false } = {}) {
  const claves: (string | undefined)[] = []
  const estados: number[] = []
  await page.route("**/api/checkout/*/pagar", async (ruta) => {
    claves.push(ruta.request().headers()["idempotency-key"])
    const respuesta = await ruta.fetch()
    estados.push(respuesta.status())
    if (perderLaPrimera && estados.length === 1) await ruta.abort()
    else await ruta.fulfill({ response: respuesta })
  })
  return { claves, estados }
}

test.describe("pago", etiqueta, () => {
  test(
    "RF-06-AC1: compra completa con envío y carrito vacío al final",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto, variante } = await productoConExistencia(
        page,
        (v) => v.precio < 250
      )
      await hastaElPago(page, producto)

      await expect(page.getByTestId("envio")).toHaveText("Q35.00")
      await expect(page.getByTestId("total")).toHaveText(
        quetzales(variante.precio + 35)
      )
      await expect(page.getByText("Ana Pérez")).toBeVisible()
      await expect(page.getByRole("timer")).toContainText(/1[0-5]:\d\d/)

      await pagar(page)

      await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
      await expect(enlaceCarrito(page)).toHaveAccessibleName("Carrito")
    }
  )

  test("RF-06: desde Q250 el envío es gratis", async ({ page }) => {
    const { producto } = await productoConExistencia(
      page,
      (v) => v.precio >= 250
    )
    await hastaElPago(page, producto)

    await expect(page.getByTestId("envio")).toHaveText("Gratis")
  })

  test("RF-06: el formulario pide los 4 dígitos", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)

    await pagar(page, "12")

    await expect(page.getByText("Escribe los últimos 4 dígitos")).toBeVisible()
    await expect(page).toHaveURL(/\/checkout\/\d+$/)
  })

  test("RF-06: una tarjeta rechazada deja pagar con otra usando otra clave", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const { claves, estados } = await vigilarPagos(page)

    await pagar(page, "0000")
    await expect(page.getByText("La tarjeta fue rechazada")).toBeVisible()

    await pagar(page, "4242")

    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
    expect(estados).toEqual([402, 201])
    expect(claves[0]).not.toBe(claves[1])
  })

  test("RF-06-AC2: doble clic en pagar envía un solo pago", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const { estados } = await vigilarPagos(page)

    await campoTarjeta(page).fill("4242")
    await botonPagar(page).dblclick()

    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
    expect(estados).toEqual([201])
  })

  test(
    "RF-06-AC2: si se pierde la respuesta, reintentar no cobra dos veces",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto } = await productoConExistencia(page)
      await hastaElPago(page, producto)
      const { claves, estados } = await vigilarPagos(page, {
        perderLaPrimera: true,
      })

      await pagar(page)
      await expect(page.getByText("No pudimos confirmar el pago")).toBeVisible()
      await botonPagar(page).click()

      await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
      expect(estados).toEqual([201, 200])
      expect(claves[0]).toBe(claves[1])
    }
  )

  test(
    "RF-06-AC2: recargar tras perder la respuesta recupera el pedido",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto } = await productoConExistencia(page)
      await hastaElPago(page, producto)
      const { claves, estados } = await vigilarPagos(page, {
        perderLaPrimera: true,
      })

      await pagar(page)
      await expect(page.getByText("No pudimos confirmar el pago")).toBeVisible()
      await page.reload()

      await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
      expect(estados).toEqual([201, 200])
      expect(claves[0]).toBe(claves[1])
    }
  )

  test(
    "RF-06-AC2: con un cobro en duda no se puede cambiar la tarjeta",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto } = await productoConExistencia(page)
      await hastaElPago(page, producto)
      const { claves, estados } = await vigilarPagos(page, {
        perderLaPrimera: true,
      })

      await pagar(page)
      await expect(page.getByText("No pudimos confirmar el pago")).toBeVisible()

      await expect(campoTarjeta(page)).not.toBeEditable()
      await expect(campoTarjeta(page)).toHaveValue("4242")

      await botonPagar(page).click()
      await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
      expect(estados).toEqual([201, 200])
      expect(claves[0]).toBe(claves[1])
    }
  )

  test(
    "RF-06-AC2: abrir el carrito con un cobro en duda no cancela y lleva a revisarlo",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto } = await productoConExistencia(page)
      await hastaElPago(page, producto)
      await vigilarPagos(page, { perderLaPrimera: true })
      const cancelaciones: string[] = []
      page.on("request", (peticion) => {
        if (
          peticion.method() === "DELETE" &&
          peticion.url().includes("/checkout")
        ) {
          cancelaciones.push(peticion.url())
        }
      })

      await pagar(page)
      await expect(page.getByText("No pudimos confirmar el pago")).toBeVisible()
      await page.getByRole("link", { name: /^Carrito/ }).click()

      await page.getByRole("link", { name: "Revisar mi pago" }).click()

      await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
      expect(cancelaciones).toEqual([])
    }
  )

  test("RF-06: salir mientras se paga no cancela y al confirmar lleva al pedido", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    let soltar = () => {}
    const barrera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/checkout/*/pagar", async (ruta) => {
      await barrera
      await ruta.fallback()
    })
    const cancelaciones: string[] = []
    page.on("request", (peticion) => {
      if (
        peticion.method() === "DELETE" &&
        peticion.url().includes("/checkout")
      ) {
        cancelaciones.push(peticion.url())
      }
    })

    await pagar(page)
    await expect(
      page.getByRole("main").getByRole("link", { name: "Volver al carrito" })
    ).toBeHidden()
    await page.getByRole("link", { name: /^Carrito/ }).click()
    await expect(page).toHaveURL(/\/carrito$/)
    soltar()

    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
    expect(cancelaciones).toEqual([])
  })

  test("RF-06: una falla del servidor conserva la clave", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const claves: (string | undefined)[] = []
    let intentos = 0
    await page.route("**/api/checkout/*/pagar", async (ruta) => {
      claves.push(ruta.request().headers()["idempotency-key"])
      intentos += 1
      if (intentos === 1) await ruta.fulfill({ status: 503 })
      else await ruta.fallback()
    })

    await pagar(page)
    await expect(page.getByText("No pudimos confirmar el pago")).toBeVisible()
    await botonPagar(page).click()

    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
    expect(claves[0]).toBe(claves[1])
  })

  test("RF-06: un pago en proceso se reintenta solo", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    let intentos = 0
    await page.route("**/api/checkout/*/pagar", async (ruta) => {
      intentos += 1
      if (intentos > 1) return ruta.fallback()
      return ruta.fulfill({
        status: 409,
        json: {
          error: {
            code: "IDEMPOTENCIA_EN_PROCESO",
            message: "Este pago todavía se está procesando",
          },
        },
      })
    })

    await pagar(page)

    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)
    expect(intentos).toBe(2)
  })

  test("RF-06: el aviso de reserva desaparece al vencer, con la página abierta", async ({
    page,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    let primera = true
    await page.route("**/api/carrito", async (ruta) => {
      const original = await ruta.fetch()
      const cuerpo = (await original.json()) as {
        carrito: {
          idCheckoutActivo: number | null
          segundosReserva: number | null
        }
      }
      if (primera) {
        cuerpo.carrito.segundosReserva = 1
        primera = false
      } else {
        cuerpo.carrito.idCheckoutActivo = null
        cuerpo.carrito.segundosReserva = null
      }
      await ruta.fulfill({ response: original, json: cuerpo })
    })

    await page.goto("/carrito")
    const continuar = page.getByRole("link", {
      name: "Continuar con mi reserva",
    })
    await expect(continuar).toBeVisible()

    await expect(continuar).toBeHidden({ timeout: 8000 })
  })

  test("RF-06: pagar desde otra pestaña también avisa si la respuesta se pierde", async ({
    page,
    context,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)

    const otra = await context.newPage()
    await otra.goto("/carrito")
    await otra.getByRole("link", { name: "Continuar con mi reserva" }).click()
    await expect(botonPagar(otra)).toBeVisible()
    await otra.route("**/api/checkout/*/pagar", (ruta) => ruta.abort())

    await pagar(otra)
    await expect(otra.getByText("No pudimos confirmar el pago")).toBeVisible()

    await otra.goto("/carrito")
    await expect(otra.getByText("Tienes un pago sin confirmar")).toBeVisible()
  })

  test("RF-06: si el carrito cambió no cobra y lleva de vuelta", async ({
    page,
    context,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)

    const otra = await context.newPage()
    await otra.goto(`/productos/${producto.idProducto}`)
    await otra.getByRole("button", { name: "Agregar al carrito" }).click()
    await expect(enlaceCarrito(otra)).toHaveAccessibleName(
      "Carrito, 2 artículos"
    )
    await otra.close()

    await pagar(page)

    await expect(page.getByRole("alert")).toContainText(
      "porque cambió el carrito"
    )
    await expect(botonPagar(page)).toBeHidden()
    await page.getByRole("link", { name: "Volver al carrito" }).click()
    await expect(lineas(page)).toHaveCount(1)
  })

  test("RF-06: al vencer la reserva ya no deja pagar", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const vence = Date.now() + 2000
    await page.route("**/api/checkout/*", async (ruta) => {
      const original = await ruta.fetch()
      const cuerpo = (await original.json()) as {
        checkout: { segundosRestantes: number }
      }
      cuerpo.checkout.segundosRestantes = Math.max(
        0,
        Math.ceil((vence - Date.now()) / 1000)
      )
      await ruta.fulfill({ response: original, json: cuerpo })
    })

    await page.reload()

    await expect(page.getByText("Tu reserva venció")).toBeVisible()
    await expect(botonPagar(page)).toBeHidden()
    await expect(
      page.getByRole("link", { name: "Volver al carrito" })
    ).toBeVisible()
  })

  test("RF-06: recargar no reinicia el temporizador", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const url = page.url()

    await page.reload()

    expect(page.url()).toBe(url)
    await expect(page.getByRole("timer")).toContainText(/14:\d\d/)
    await expect(botonPagar(page)).toBeVisible()
  })

  test("RF-06: un pago ya hecho no se puede repetir desde otra pestaña", async ({
    page,
    context,
  }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    const url = page.url()
    await pagar(page)
    await expect(page).toHaveURL(/\/mis-pedidos\/\d+$/)

    const otra = await context.newPage()
    await otra.goto(url)

    await expect(otra.getByText("Este pago ya se completó")).toBeVisible()
    await expect(botonPagar(otra)).toBeHidden()
    await expect(
      otra.getByRole("link", { name: "Ver mis pedidos" })
    ).toBeVisible()
  })

  test("RF-02: un id inválido o ajeno no muestra nada", async ({ page }) => {
    await nuevoCliente(page)

    await page.goto("/checkout/abc")
    await expect(page.getByText("Este pago no existe")).toBeVisible()

    await page.goto("/checkout/999999")
    await expect(page.getByText("Este pago no existe")).toBeVisible()
  })

  test("RF-06: un error al cargar deja reintentar", async ({ page }) => {
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    await page.route("**/api/checkout/*", (ruta) =>
      ruta.fulfill({ status: 503 })
    )

    await page.reload()
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/checkout/*")
    await page.getByRole("button", { name: "Reintentar" }).click()
    await expect(botonPagar(page)).toBeVisible()
  })

  test("RF-06: a 390 px no hay desborde en el pago", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { producto } = await productoConExistencia(page)
    await hastaElPago(page, producto)

    const desborde = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
    expect(desborde).toBeLessThanOrEqual(0)
  })
})

test.describe("mis pedidos", etiqueta, () => {
  const encabezadoPedido = (page: Page) =>
    page.getByRole("heading", { name: /^Pedido SC-\d+$/ })
  const filtroEstado = (page: Page) =>
    page.getByRole("combobox", { name: "Filtrar por estado" })
  const botonCancelar = (page: Page) =>
    page.getByRole("button", { name: "Cancelar pedido" })
  const historial = (page: Page) =>
    page.getByRole("list", { name: "Historial" })

  async function comprar(page: Page) {
    const { producto, variante } = await productoConExistencia(page)
    await hastaElPago(page, producto)
    await pagar(page)
    await expect(encabezadoPedido(page)).toBeVisible()
    const idPedido = Number(new URL(page.url()).pathname.split("/").pop())
    return { idPedido, producto, variante }
  }

  for (const ancho of [820, 390]) {
    test(`la compra completa cabe a ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 })
      const sinDesborde = async () => {
        await page.waitForLoadState("networkidle")
        const sobrante = await page.evaluate(() => {
          const raiz = document.documentElement
          return raiz.scrollWidth - raiz.clientWidth
        })
        expect(sobrante, page.url()).toBeLessThanOrEqual(0)
      }
      const { producto } = await productoConExistencia(page)

      await clienteListoParaPagar(page, producto)
      await sinDesborde()
      await page.goto("/checkout")
      await sinDesborde()
      await page.getByRole("button", { name: "Reservar y pagar" }).click()
      await expect(botonPagar(page)).toBeVisible()
      await sinDesborde()
      await pagar(page)
      await expect(encabezadoPedido(page)).toBeVisible()
      await sinDesborde()
      await page.goto("/mis-pedidos")
      await expect(filtroEstado(page)).toBeVisible()
      await sinDesborde()
    })
  }

  /** El operador mueve el pedido por el API, en otra sesión, como pasaría en la tienda. */
  async function avanzar(
    request: APIRequestContext,
    idPedido: number,
    ...estados: string[]
  ) {
    const sesion = await request.post("/api/auth/login", { data: OPERADOR })
    const { accessToken } = (await sesion.json()) as { accessToken: string }
    for (const estado of estados) {
      const respuesta = await request.post(`/api/pedidos/${idPedido}/estado`, {
        data: { estado },
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      expect(respuesta.ok()).toBe(true)
    }
  }

  async function elegirEstado(page: Page, estado: string) {
    await filtroEstado(page).click()
    await page.getByRole("option", { name: estado, exact: true }).click()
  }

  test(
    "RF-07: el detalle muestra líneas, dirección, IVA e historial",
    { tag: "@sesion" },
    async ({ page }) => {
      const { producto, variante } = await comprar(page)

      await expect(page.getByText(producto.nombre)).toBeVisible()
      await expect(page.getByText("Ana Pérez")).toBeVisible()
      await expect(page.getByTestId("subtotal")).toHaveText(
        quetzales(variante.precio)
      )
      await expect(page.getByTestId("iva")).toHaveText(/^Q\d/)
      await expect(page.getByTestId("estado-pedido")).toHaveText("Pagado")
      await expect(historial(page).getByRole("listitem")).toHaveCount(2)
      await expect(historial(page)).toContainText("Pago aprobado")
      await expect(historial(page)).toContainText("Sistema")
      await expect(historial(page)).toContainText(/\d{4}, \d{2}:\d{2}/)
    }
  )

  test("RF-07: la lista lleva al detalle del pedido", async ({ page }) => {
    await comprar(page)
    const numero = await encabezadoPedido(page).textContent()

    await page.goto("/mis-pedidos")
    await page
      .getByRole("link", { name: numero!.replace("Pedido ", "") })
      .click()

    await expect(encabezadoPedido(page)).toHaveText(numero!)
  })

  test("RF-07: sin pedidos invita a comprar", async ({ page }) => {
    await nuevoCliente(page)
    await page.goto("/mis-pedidos")

    await expect(page.getByText("Aún no tienes pedidos")).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Ver productos" })
    ).toBeVisible()
  })

  test("RF-07: el filtro vive en la URL y sobrevive a recargar", async ({
    page,
  }) => {
    await comprar(page)
    await page.goto("/mis-pedidos")
    await expect(page.getByRole("row")).toHaveCount(2)

    await elegirEstado(page, "Entregado")

    await expect(page).toHaveURL(/estado=Entregado/)
    await expect(
      page.getByText("No tienes pedidos en este estado")
    ).toBeVisible()

    await page.reload()
    await expect(
      page.getByText("No tienes pedidos en este estado")
    ).toBeVisible()
    await expect(filtroEstado(page)).toHaveText(/Entregado/)

    await elegirEstado(page, "Todos los estados")
    await expect(page.getByRole("row")).toHaveCount(2)
    await expect(page).not.toHaveURL(/estado=/)
  })

  test("RF-07: al quitar un filtro vacío no dice que no hay pedidos", async ({
    page,
  }) => {
    await comprar(page)
    await page.goto("/mis-pedidos?estado=Entregado")
    await expect(
      page.getByText("No tienes pedidos en este estado")
    ).toBeVisible()
    let soltar = () => {}
    const barrera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/pedidos?*", async (ruta) => {
      await barrera
      await ruta.abort()
    })

    await elegirEstado(page, "Todos los estados")

    await expect(page).not.toHaveURL(/estado=/)
    await expect(page.getByText("Aún no tienes pedidos")).toBeHidden()
    await expect(
      page.getByText("No tienes pedidos en este estado")
    ).toBeHidden()

    soltar()
    await expect(page.getByText("No se pudo cargar")).toBeVisible()
    await expect(page.getByText("Aún no tienes pedidos")).toBeHidden()
  })

  test("RF-07: la página vive en la URL", async ({ page }) => {
    await entrar(page, {
      correo: "cliente20@shopcart.gt",
      contrasena: "Cliente1234",
    })
    await expect(miCuenta(page)).toBeVisible()
    await page.goto("/mis-pedidos")
    await expect(page.getByText(/^1 a 10 de \d+$/)).toBeVisible()

    await page.getByRole("button", { name: "Página siguiente" }).click()

    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByText(/^11 a \d+ de \d+$/)).toBeVisible()

    await page.reload()
    await expect(page.getByText(/^11 a \d+ de \d+$/)).toBeVisible()
  })

  test("RF-07: filtros inválidos en la URL se ignoran", async ({ page }) => {
    await comprar(page)

    await page.goto("/mis-pedidos?estado=Inventado&page=abc")

    await expect(page.getByRole("row")).toHaveCount(2)
    await expect(page.getByText("No se pudo cargar")).toBeHidden()
  })

  test("RF-07: una falla al cargar deja reintentar", async ({ page }) => {
    await nuevoCliente(page)
    await page.route("**/api/pedidos?*", (ruta) => ruta.abort())
    await page.goto("/mis-pedidos")
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/pedidos?*")
    await page.getByRole("button", { name: "Reintentar" }).click()

    await expect(page.getByText("Aún no tienes pedidos")).toBeVisible()
  })

  test("RF-07: cancelar pide confirmación y deja constancia", async ({
    page,
  }) => {
    await comprar(page)

    await botonCancelar(page).click()
    await page.getByRole("button", { name: "Volver" }).click()
    await expect(page.getByTestId("estado-pedido")).toHaveText("Pagado")

    await botonCancelar(page).click()
    await page.getByRole("button", { name: "Sí, cancelar" }).click()

    await expect(page.getByTestId("estado-pedido")).toHaveText("Cancelado")
    await expect(botonCancelar(page)).toBeHidden()
    await expect(historial(page).getByRole("listitem")).toHaveCount(3)
  })

  test("RF-07: en preparación el cliente ya no puede cancelar", async ({
    page,
    request,
  }) => {
    const { idPedido } = await comprar(page)

    await avanzar(request, idPedido, "EnPreparacion")
    await page.reload()

    await expect(page.getByTestId("estado-pedido")).toHaveText("En preparación")
    await expect(botonCancelar(page)).toBeHidden()
  })

  test("RF-07: si lo despachan antes de cancelar, avisa y muestra el estado real", async ({
    page,
    request,
  }) => {
    const { idPedido } = await comprar(page)
    await expect(botonCancelar(page)).toBeVisible()

    await avanzar(request, idPedido, "EnPreparacion", "Despachado")
    await botonCancelar(page).click()
    await page.getByRole("button", { name: "Sí, cancelar" }).click()

    await expect(page.getByRole("alert")).toContainText(
      "ya no se puede cancelar"
    )
    await expect(page.getByTestId("estado-pedido")).toHaveText("Despachado")
    await expect(botonCancelar(page)).toBeHidden()
  })

  test("RF-02: un pedido ajeno o un id inválido no muestran nada", async ({
    page,
  }) => {
    await nuevoCliente(page)

    for (const ruta of ["/mis-pedidos/1", "/mis-pedidos/abc"]) {
      await page.goto(ruta)
      await expect(page.getByText("Este pedido no existe")).toBeVisible()
    }
  })

  test("RF-07: en un teléfono la tabla se lee completa, sin desplazarla", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await entrar(page, {
      correo: "cliente20@shopcart.gt",
      contrasena: "Cliente1234",
    })
    await expect(miCuenta(page)).toBeVisible()
    await page.goto("/mis-pedidos")
    await expect(page.getByRole("row").nth(5)).toBeVisible()

    const recortada = await page.getByRole("table").evaluate((tabla) => {
      const marco = tabla.parentElement!
      return marco.scrollWidth - marco.clientWidth
    })

    expect(recortada).toBeLessThanOrEqual(0)
    await expect(
      page.getByText("Devuelto parcialmente").first()
    ).toBeInViewport({ ratio: 1 })
  })

  test("RF-07: lista y detalle caben en un teléfono", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await comprar(page)
    const desborde = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )

    expect(await desborde()).toBeLessThanOrEqual(0)

    await page.goto("/mis-pedidos")
    await expect(page.getByRole("row")).toHaveCount(2)
    expect(await desborde()).toBeLessThanOrEqual(0)
  })
})
