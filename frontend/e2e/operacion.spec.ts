import { randomUUID } from "node:crypto"

import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

import {
  ADMIN,
  CLIENTE,
  correoNuevo,
  entrar,
  OPERADOR,
  productoConExistencia,
  quetzales,
} from "./ayudas"

const etiqueta = { tag: "@operacion" }

async function tokenDe(request: APIRequestContext, cuenta: typeof ADMIN) {
  const sesion = await request.post("/api/auth/login", { data: cuenta })
  expect(sesion.ok()).toBe(true)
  return ((await sesion.json()) as { accessToken: string }).accessToken
}

const conToken = (token: string, extra = {}) => ({
  Authorization: `Bearer ${token}`,
  ...extra,
})

/** Compra completa por el API: cada prueba trabaja con un cliente y un pedido propios. */
async function crearPedido(
  page: Page,
  request: APIRequestContext,
  { dosLineas = false } = {}
) {
  const { producto, variante } = await productoConExistencia(page)
  const otro = dosLineas
    ? await productoConExistencia(page, undefined, { desdeElFinal: true })
    : undefined
  const cuenta = { correo: correoNuevo(), contrasena: "Segura1234" }
  const apellidos = `Operación ${Math.floor(Math.random() * 1e8)}`
  await request.post("/api/auth/registro", {
    data: { ...cuenta, nombres: "Prueba", apellidos },
  })
  const headers = conToken(await tokenDe(request, cuenta))

  const direccion = await request.post("/api/direcciones", {
    headers,
    data: {
      nombreRecibe: "Ana Pérez",
      linea1: "6a avenida 1-23",
      municipio: "Guatemala",
      departamento: "Guatemala",
      telefono: "55551234",
    },
  })
  const { direccion: guardada } = (await direccion.json()) as {
    direccion: { idDireccion: number }
  }
  const linea = await request.post("/api/carrito/items", {
    headers,
    data: { idVariante: variante.idVariante, cantidad: 2 },
  })
  expect(linea.ok()).toBe(true)
  if (otro) {
    const segunda = await request.post("/api/carrito/items", {
      headers,
      data: { idVariante: otro.variante.idVariante, cantidad: 1 },
    })
    expect(segunda.ok()).toBe(true)
  }
  const inicio = await request.post("/api/checkout", {
    headers,
    data: { idDireccion: guardada.idDireccion },
  })
  const { checkout } = (await inicio.json()) as {
    checkout: { idCheckout: number; resumen: { total: number } }
  }
  const pago = await request.post(
    `/api/checkout/${checkout.idCheckout}/pagar`,
    {
      headers: { ...headers, "Idempotency-Key": randomUUID() },
      data: {
        totalEsperado: checkout.resumen.total,
        tarjeta: { ultimosDigitos: "4242" },
      },
    }
  )
  expect(pago.ok()).toBe(true)
  const { pedido } = (await pago.json()) as {
    pedido: { idPedido: number; numeroPedido: string }
  }

  const detalle = await request.get(`/api/pedidos/${pedido.idPedido}`, {
    headers: conToken(await tokenDe(request, OPERADOR)),
  })
  const { pedido: completo } = (await detalle.json()) as {
    pedido: { cliente: { idUsuario: number; nombre: string; correo: string } }
  }
  return {
    ...pedido,
    cliente: completo.cliente,
    total: checkout.resumen.total,
    idVariante: variante.idVariante,
    precio: variante.precio,
    producto: producto.nombre,
    otroProducto: otro?.producto.nombre,
  }
}

/** Otro operador mueve el pedido por el API, en su propia sesión. */
async function avanzar(
  request: APIRequestContext,
  idPedido: number,
  ...estados: string[]
) {
  const headers = conToken(await tokenDe(request, OPERADOR))
  for (const estado of estados) {
    const respuesta = await request.post(`/api/pedidos/${idPedido}/estado`, {
      headers,
      data: { estado },
    })
    expect(respuesta.ok()).toBe(true)
  }
}

async function abrir(page: Page, consulta = "", cuenta = OPERADOR) {
  await entrar(page, cuenta)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(`/panel/pedidos${consulta}`)
  await expect(
    page.getByRole("heading", { name: "Pedidos", level: 1 })
  ).toBeVisible()
}

const fila = (page: Page, numero: string) =>
  page.getByRole("row").filter({ hasText: numero })

const hoy = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guatemala" }).format(
    new Date()
  )

test.describe("lista de pedidos", etiqueta, () => {
  test("RF-07: el operador ve número, cliente, estado y total", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)

    await abrir(page, `?idCliente=${pedido.cliente.idUsuario}`)

    const renglon = fila(page, pedido.numeroPedido)
    await expect(renglon).toContainText(pedido.cliente.nombre)
    await expect(renglon).toContainText("Pagado")
    await expect(renglon).toContainText(quetzales(pedido.total))
    await expect(
      renglon.getByRole("link", { name: pedido.numeroPedido })
    ).toHaveAttribute("href", `/panel/pedidos/${pedido.idPedido}`)
  })

  test("el administrador también entra", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await abrir(page, `?idCliente=${pedido.cliente.idUsuario}`, ADMIN)
    await expect(fila(page, pedido.numeroPedido)).toBeVisible()
  })

  test("un cliente no entra, ni por la URL", async ({ page }) => {
    await entrar(page, CLIENTE)
    await expect(page).not.toHaveURL(/\/entrar/)
    await page.goto("/panel/pedidos")
    await expect(
      page.getByRole("heading", { name: "Pedidos", level: 1 })
    ).toBeHidden()
  })

  test("RF-08: el filtro de estado vive en la URL y sobrevive a recargar", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await avanzar(request, pedido.idPedido, "EnPreparacion")
    await abrir(page, `?idCliente=${pedido.cliente.idUsuario}`)
    await expect(fila(page, pedido.numeroPedido)).toBeVisible()

    await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
    await page.getByRole("option", { name: "Despachado", exact: true }).click()
    await expect(page).toHaveURL(/estado=Despachado/)
    await expect(
      page.getByText("No hay pedidos con esos filtros")
    ).toBeVisible()

    await page.reload()
    await expect(
      page.getByText("No hay pedidos con esos filtros")
    ).toBeVisible()

    await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
    await page
      .getByRole("option", { name: "En preparación", exact: true })
      .click()
    await expect(fila(page, pedido.numeroPedido)).toBeVisible()
  })

  test("RF-08: filtra por cliente desde una fila y se puede quitar", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    const otro = await crearPedido(page, request)
    await abrir(page)

    await page
      .getByRole("link", { name: `Ver pedidos de ${pedido.cliente.nombre}` })
      .first()
      .click()

    await expect(page).toHaveURL(
      new RegExp(`idCliente=${pedido.cliente.idUsuario}`)
    )
    await expect(fila(page, pedido.numeroPedido)).toBeVisible()
    await expect(fila(page, otro.numeroPedido)).toBeHidden()
    await expect(
      page.getByText(`Cliente: ${pedido.cliente.nombre}`)
    ).toBeVisible()

    await page.getByRole("button", { name: "Quitar cliente" }).click()
    await expect(page).not.toHaveURL(/idCliente/)
    await expect(fila(page, otro.numeroPedido)).toBeVisible()
  })

  test("RF-08: filtra por rango de fechas y conserva los demás filtros", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrir(page, `?idCliente=${pedido.cliente.idUsuario}`)

    await page.getByLabel("Desde").fill(hoy())
    await page.getByLabel("Hasta").fill(hoy())
    await expect(page).toHaveURL(new RegExp(`desde=${hoy()}&hasta=${hoy()}`))
    await expect(page).toHaveURL(/idCliente=/)
    await expect(fila(page, pedido.numeroPedido)).toBeVisible()

    await page.getByLabel("Hasta").clear()
    await page.getByLabel("Desde").fill("2099-01-01")
    await expect(
      page.getByText("No hay pedidos con esos filtros")
    ).toBeVisible()
  })

  for (const [caso, otraFecha] of [
    ["con Desde puesto", "&desde=2026-01-01"],
    ["sin otra fecha", ""],
  ]) {
    test(`RF-08: una fecha se escribe con el teclado, ${caso}`, async ({
      page,
      request,
    }) => {
      const pedido = await crearPedido(page, request)
      await abrir(page, `?idCliente=${pedido.cliente.idUsuario}${otraFecha}`)
      await expect(fila(page, pedido.numeroPedido)).toBeVisible()
      const consultas: string[] = []
      page.on("request", (peticion) => {
        if (/\/api\/pedidos\?/.test(peticion.url()))
          consultas.push(peticion.url())
      })

      // `focus` y no `click`: un clic al centro cae en un segmento intermedio de la fecha.
      await page.getByLabel("Hasta").focus()
      await page.keyboard.type("12312099", { delay: 30 })

      await expect(page).toHaveURL(/hasta=2099-12-31/)
      await expect(page.getByLabel("Hasta")).toHaveValue("2099-12-31")
      await expect(fila(page, pedido.numeroPedido)).toBeVisible()
      await expect.poll(() => consultas.length).toBe(1)
      expect(consultas[0]).toContain("hasta=2100-01-01")
    })
  }

  test("mientras cargan los pedidos de un cliente no muestra el nombre de otro", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await crearPedido(page, request)
    await abrir(page)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route(/\/api\/pedidos\?.*idCliente=/, async (ruta) => {
      await espera
      await ruta.continue()
    })

    await page
      .getByRole("link", { name: `Ver pedidos de ${pedido.cliente.nombre}` })
      .first()
      .click()

    // La consulta sigue detenida: el nombre sale de la fila de ese cliente, no de la primera.
    await expect(
      page.getByText(`Cliente: ${pedido.cliente.nombre}`)
    ).toBeVisible()
    soltar()
    await expect(page).toHaveURL(/idCliente=/)
  })

  test("limpiar quita todos los filtros", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await abrir(
      page,
      `?idCliente=${pedido.cliente.idUsuario}&estado=Cancelado&desde=2099-01-01`
    )
    await expect(
      page.getByText("No hay pedidos con esos filtros")
    ).toBeVisible()

    await page.getByRole("button", { name: "Limpiar filtros" }).click()

    await expect(page).toHaveURL(/\/panel\/pedidos$/)
    await expect(
      page.getByRole("button", { name: "Limpiar filtros" })
    ).toBeHidden()
  })

  test("una URL inválida se ignora", async ({ page }) => {
    await abrir(
      page,
      "?estado=Nada&page=abc&desde=ayer&hasta=2026-13-40&idCliente=-1"
    )

    await expect(
      page.getByRole("button", { name: "Limpiar filtros" })
    ).toBeHidden()
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("si falla la carga ofrece reintentar", async ({ page }) => {
    let fallar = true
    await page.route(/\/api\/pedidos(\?|$)/, (ruta) =>
      fallar
        ? ruta.fulfill({ status: 503, json: { error: { message: "Caído" } } })
        : ruta.fallback()
    )
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto("/panel/pedidos")
    const reintentar = page.getByRole("button", { name: /Reintentar/i })
    await expect(reintentar).toBeVisible({ timeout: 15_000 })

    fallar = false
    await reintentar.click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  for (const [ancho, alto] of [
    [390, 844],
    [820, 1180],
  ]) {
    test(`la tabla cabe sin desborde a ${ancho} px`, async ({
      page,
      request,
    }) => {
      const pedido = await crearPedido(page, request)
      await page.setViewportSize({ width: ancho, height: alto })
      await abrir(page, `?idCliente=${pedido.cliente.idUsuario}`)

      const total = fila(page, pedido.numeroPedido).getByText(
        quetzales(pedido.total)
      )
      await expect(total).toBeInViewport({ ratio: 1 })
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(sobra).toBeLessThanOrEqual(0)
    })
  }
})

async function abrirDetalle(page: Page, idPedido: number, cuenta = OPERADOR) {
  await entrar(page, cuenta)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(`/panel/pedidos/${idPedido}`)
}

const estadoActual = (page: Page) => page.getByTestId("estado-pedido")

const historial = (page: Page) =>
  page.getByRole("list", { name: "Historial" }).getByRole("listitem")

async function pasarA(page: Page, estado: string, comentario?: string) {
  await page.getByRole("button", { name: `Pasar a ${estado}` }).click()
  if (comentario) await page.getByLabel("Comentario").fill(comentario)
  await page.getByRole("button", { name: "Confirmar" }).click()
  await expect(estadoActual(page)).toHaveText(estado)
}

test.describe("detalle y estados", etiqueta, () => {
  test("RF-07: muestra cliente, líneas, entrega, total e historial", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)

    await expect(
      page.getByRole("heading", { name: `Pedido ${pedido.numeroPedido}` })
    ).toBeVisible()
    await expect(
      page.getByText(pedido.cliente.nombre, { exact: true })
    ).toBeVisible()
    await expect(page.getByText(pedido.cliente.correo)).toBeVisible()
    await expect(page.getByText("Ana Pérez")).toBeVisible()
    await expect(page.getByTestId("total")).toHaveText(quetzales(pedido.total))
    await expect(estadoActual(page)).toHaveText("Pagado")
    await expect(historial(page).last()).toContainText("Sistema")
  })

  test("RF-07-AC: avanza hasta entregado y el historial dice quién y desde dónde", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)

    await pasarA(page, "En preparación", "Armando el paquete")
    await expect(historial(page).last()).toContainText(
      "Pagado → En preparación"
    )
    await expect(historial(page).last()).toContainText("Armando el paquete")
    await expect(historial(page).last()).toContainText("Operador")

    await pasarA(page, "Despachado")
    await pasarA(page, "Entregado")
    await expect(page.getByRole("button", { name: /Pasar a/ })).toBeHidden()
  })

  test("RF-07: desde Despachado ya no se puede cancelar", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await avanzar(request, pedido.idPedido, "EnPreparacion")
    await abrirDetalle(page, pedido.idPedido)
    await expect(
      page.getByRole("button", { name: "Cancelar pedido" })
    ).toBeVisible()

    await pasarA(page, "Despachado")

    await expect(
      page.getByRole("button", { name: "Cancelar pedido" })
    ).toBeHidden()
  })

  test("RF-07-AC: cancelar pide confirmar y devuelve las unidades", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)

    await page.getByRole("button", { name: "Cancelar pedido" }).click()
    await page.getByRole("button", { name: "Volver" }).click()
    await expect(estadoActual(page)).toHaveText("Pagado")

    await page.getByRole("button", { name: "Cancelar pedido" }).click()
    await page.getByLabel("Comentario").fill("Sin existencia real")
    await page.getByRole("button", { name: "Sí, cancelar" }).click()

    await expect(estadoActual(page)).toHaveText("Cancelado")
    await expect(historial(page).last()).toContainText("Sin existencia real")
    await expect(page.getByRole("button", { name: /Pasar a/ })).toBeHidden()

    // Por el kardex y no por la existencia: otras pruebas compran la misma variante en paralelo.
    const respuesta = await request.get(
      `/api/inventario/variantes/${pedido.idVariante}/kardex?pageSize=100`,
      { headers: conToken(await tokenDe(request, OPERADOR)) }
    )
    const { items } = (await respuesta.json()) as {
      items: { tipo: string; cantidad: number; idPedido: number | null }[]
    }
    expect(items).toContainEqual(
      expect.objectContaining({
        tipo: "CANCELACION",
        cantidad: 2,
        idPedido: pedido.idPedido,
      })
    )
  })

  test("si otra persona ya lo movió, avisa y muestra el estado real", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)
    await expect(estadoActual(page)).toHaveText("Pagado")

    await avanzar(request, pedido.idPedido, "EnPreparacion", "Despachado")
    await page.getByRole("button", { name: "Pasar a En preparación" }).click()
    await page.getByRole("button", { name: "Confirmar" }).click()

    await expect(page.getByRole("alert")).toBeVisible()
    await expect(estadoActual(page)).toHaveText("Despachado")
    await expect(
      page.getByRole("button", { name: "Pasar a Entregado" })
    ).toBeVisible()
  })

  test("el diálogo avisa que el cliente verá el comentario", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)

    await page.getByRole("button", { name: "Pasar a En preparación" }).click()

    await expect(page.getByRole("dialog")).toContainText(
      "El cliente verá este comentario"
    )
  })

  test("el doble clic registra un solo cambio", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)
    await expect(historial(page)).toHaveCount(2)

    await page.getByRole("button", { name: "Pasar a En preparación" }).click()
    await page.getByRole("button", { name: "Confirmar" }).dblclick()

    await expect(estadoActual(page)).toHaveText("En preparación")
    await expect(historial(page)).toHaveCount(3)
    await expect(page.getByRole("alert")).toBeHidden()
  })

  test("mientras se guarda el diálogo no se cierra", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/pedidos/*/estado", async (ruta) => {
      await espera
      await ruta.continue()
    })

    await page.getByRole("button", { name: "Pasar a En preparación" }).click()
    await page.getByRole("button", { name: "Confirmar" }).click()
    await expect(page.getByRole("button", { name: "Volver" })).toBeDisabled()
    await page.keyboard.press("Escape")
    // Más que la animación de salida: si se cerrara, el botón ya no estaría.
    await page.waitForTimeout(500)
    await expect(page.getByRole("button", { name: "Volver" })).toBeVisible()
    soltar()

    await expect(estadoActual(page)).toHaveText("En preparación")
    await expect(page.getByRole("button", { name: "Volver" })).toBeHidden()
  })

  test("volver a la lista conserva los filtros y muestra el estado nuevo", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await abrir(page, `?idCliente=${pedido.cliente.idUsuario}&estado=Pagado`)

    await page.getByRole("link", { name: pedido.numeroPedido }).click()
    await pasarA(page, "En preparación")
    await page
      .getByRole("link", { name: "Pedidos", exact: true })
      .last()
      .click()

    await expect(page).toHaveURL(/estado=Pagado/)
    await expect(page).toHaveURL(/idCliente=/)
    await expect(
      page.getByText("No hay pedidos con esos filtros")
    ).toBeVisible()
  })

  test("el menú marca Pedidos en el detalle", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await abrirDetalle(page, pedido.idPedido)
    await expect(
      page
        .getByRole("navigation", { name: "Menú del panel" })
        .getByRole("link", { name: "Pedidos" })
    ).toHaveAttribute("aria-current", "page")
  })

  test("un pedido que no existe y un id inválido lo dicen", async ({
    page,
  }) => {
    await abrirDetalle(page, 2147483647)
    await expect(page.getByText("Este pedido no existe")).toBeVisible()

    await page.goto("/panel/pedidos/abc")
    await expect(page.getByText("Este pedido no existe")).toBeVisible()
  })

  test("un cliente no entra al detalle del panel", async ({
    page,
    request,
  }) => {
    const pedido = await crearPedido(page, request)
    await entrar(page, CLIENTE)
    await expect(page).not.toHaveURL(/\/entrar/)
    await page.goto(`/panel/pedidos/${pedido.idPedido}`)
    await expect(
      page.getByRole("heading", { name: `Pedido ${pedido.numeroPedido}` })
    ).toBeHidden()
  })

  test("si falla la carga ofrece reintentar", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    let fallar = true
    await page.route(`**/api/pedidos/${pedido.idPedido}`, (ruta) =>
      fallar
        ? ruta.fulfill({ status: 503, json: { error: { message: "Caído" } } })
        : ruta.fallback()
    )
    await abrirDetalle(page, pedido.idPedido)
    const reintentar = page.getByRole("button", { name: "Reintentar" })
    await expect(reintentar).toBeVisible({ timeout: 15_000 })

    fallar = false
    await reintentar.click()
    await expect(estadoActual(page)).toHaveText("Pagado")
  })

  test("cabe sin desborde a 390 px", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await page.setViewportSize({ width: 390, height: 844 })
    await abrirDetalle(page, pedido.idPedido)
    await expect(page.getByTestId("total")).toBeVisible()

    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(sobra).toBeLessThanOrEqual(0)
  })
})

test.describe("devoluciones", etiqueta, () => {
  async function pedidoEntregado(
    page: Page,
    request: APIRequestContext,
    opciones = {}
  ) {
    const pedido = await crearPedido(page, request, opciones)
    await avanzar(
      request,
      pedido.idPedido,
      "EnPreparacion",
      "Despachado",
      "Entregado"
    )
    await abrirDetalle(page, pedido.idPedido)
    await expect(estadoActual(page)).toHaveText("Entregado")
    return pedido
  }

  const dialogo = (page: Page) => page.getByRole("dialog")

  const abrirDevolucion = (page: Page) =>
    page.getByRole("button", { name: "Registrar devolución" }).click()

  const unidades = (page: Page, producto: string) =>
    dialogo(page).getByLabel(new RegExp(`Unidades de ${producto}`))

  const devoluciones = (page: Page) =>
    page.getByRole("list", { name: "Devoluciones" }).getByRole("listitem")

  async function guardar(page: Page) {
    await page.getByRole("button", { name: "Guardar devolución" }).click()
  }

  test("RF-07-AC: devolución parcial, reintegro del servidor y kardex", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)

    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Talla incorrecta")
    await guardar(page)

    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(devoluciones(page)).toHaveCount(1)
    await expect(devoluciones(page).first()).toContainText("Talla incorrecta")
    await expect(devoluciones(page).first()).toContainText(
      quetzales(pedido.precio)
    )
    await expect(page.getByText("Devueltas: 1")).toBeVisible()
    await expect(historial(page).last()).toContainText("Devuelto parcialmente")

    const respuesta = await request.get(
      `/api/inventario/variantes/${pedido.idVariante}/kardex?pageSize=100`,
      { headers: conToken(await tokenDe(request, OPERADOR)) }
    )
    const { items } = (await respuesta.json()) as {
      items: { tipo: string; cantidad: number; idPedido: number | null }[]
    }
    expect(items).toContainEqual(
      expect.objectContaining({
        tipo: "DEVOLUCION",
        cantidad: 1,
        idPedido: pedido.idPedido,
      })
    )
  })

  test("RF-07: lo que queda se devuelve después y el pedido queda Devuelto", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)

    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Primera")
    await guardar(page)
    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")

    await abrirDevolucion(page)
    await expect(unidades(page, pedido.producto)).toHaveAccessibleName(
      /máx\. 1/
    )
    await page.getByRole("button", { name: "Devolver todo" }).click()
    await expect(unidades(page, pedido.producto)).toHaveValue("1")
    await dialogo(page).getByLabel("Motivo").fill("Segunda")
    await guardar(page)

    await expect(estadoActual(page)).toHaveText("Devuelto")
    await expect(devoluciones(page)).toHaveCount(2)
    await expect(
      page.getByRole("button", { name: "Registrar devolución" })
    ).toBeHidden()
  })

  test("RF-07: devuelve por línea sin tocar las demás", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request, { dosLineas: true })

    await abrirDevolucion(page)
    await unidades(page, pedido.otroProducto!).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Una línea")
    await guardar(page)

    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(page.getByText("Devueltas: 1")).toHaveCount(1)
    await expect(
      page
        .getByRole("list", { name: "Productos" })
        .getByRole("listitem")
        .filter({ hasText: pedido.producto })
    ).not.toContainText("Devueltas")
  })

  test("RF-07-AC: valida motivo, unidades y el máximo de cada línea", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    await abrirDevolucion(page)

    await guardar(page)
    await expect(dialogo(page).getByText("Indica el motivo")).toBeVisible()
    await expect(
      dialogo(page).getByText("Indica al menos una unidad")
    ).toBeVisible()

    await dialogo(page).getByLabel("Motivo").fill("Prueba")
    for (const cantidad of ["3", "-1", "1.5"]) {
      await unidades(page, pedido.producto).fill(cantidad)
      await guardar(page)
      await expect(
        dialogo(page).getByText("Escribe un entero de 0 a 2")
      ).toBeVisible()
    }
    await page.getByRole("button", { name: "Volver", exact: true }).click()
    await expect(estadoActual(page)).toHaveText("Entregado")
  })

  test("no se ofrece antes de entregar", async ({ page, request }) => {
    const pedido = await crearPedido(page, request)
    await avanzar(request, pedido.idPedido, "EnPreparacion", "Despachado")
    await abrirDetalle(page, pedido.idPedido)
    await expect(estadoActual(page)).toHaveText("Despachado")

    await expect(
      page.getByRole("button", { name: "Registrar devolución" })
    ).toBeHidden()
  })

  test("si otra persona ya devolvió, avisa y muestra lo que quedó", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    const headers = conToken(await tokenDe(request, OPERADOR))
    const detalle = await request.get(`/api/pedidos/${pedido.idPedido}`, {
      headers,
    })
    const { pedido: completo } = (await detalle.json()) as {
      pedido: { lineas: { idPedidoDetalle: number }[] }
    }

    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("2")
    await dialogo(page).getByLabel("Motivo").fill("Tarde")

    const otra = await request.post(
      `/api/pedidos/${pedido.idPedido}/devoluciones`,
      {
        headers,
        data: {
          motivo: "Otra sesión",
          lineas: [
            {
              idPedidoDetalle: completo.lineas[0].idPedidoDetalle,
              cantidad: 1,
            },
          ],
        },
      }
    )
    expect(otra.ok()).toBe(true)
    await guardar(page)

    await expect(page.getByRole("alert")).toBeVisible()
    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(devoluciones(page)).toHaveCount(1)
  })

  test("si se pierde la respuesta avisa que pudo registrarse", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    await page.route("**/api/pedidos/*/devoluciones", async (ruta) => {
      await ruta.fetch()
      await ruta.abort("connectionfailed")
    })

    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Sin respuesta")
    await guardar(page)

    await expect(page.getByRole("alert")).toContainText(
      "pudo haberse registrado"
    )
    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(devoluciones(page)).toHaveCount(1)
  })

  test("un error del servidor también avisa que pudo registrarse", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    await page.route("**/api/pedidos/*/devoluciones", async (ruta) => {
      await ruta.fetch()
      await ruta.fulfill({ status: 502, json: {} })
    })

    await abrirDevolucion(page)
    await expect(dialogo(page)).toContainText("El cliente verá el motivo")
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Proxy caído")
    await guardar(page)

    await expect(page.getByRole("alert")).toContainText(
      "pudo haberse registrado"
    )
    await expect(devoluciones(page)).toHaveCount(1)
  })

  test("el doble clic registra una sola devolución", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Doble")
    await page.getByRole("button", { name: "Guardar devolución" }).dblclick()

    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(devoluciones(page)).toHaveCount(1)
    await expect(page.getByText("Devueltas: 1")).toBeVisible()
  })

  test("mientras se guarda el diálogo no se cierra", async ({
    page,
    request,
  }) => {
    const pedido = await pedidoEntregado(page, request)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/pedidos/*/devoluciones", async (ruta) => {
      await espera
      await ruta.continue()
    })

    await abrirDevolucion(page)
    await unidades(page, pedido.producto).fill("1")
    await dialogo(page).getByLabel("Motivo").fill("Lento")
    await guardar(page)
    await expect(
      page.getByRole("button", { name: "Volver", exact: true })
    ).toBeDisabled()
    await page.keyboard.press("Escape")
    // Más que la animación de salida: si se cerrara, el botón ya no estaría.
    await page.waitForTimeout(500)
    await expect(
      page.getByRole("button", { name: "Volver", exact: true })
    ).toBeVisible()
    soltar()

    await expect(estadoActual(page)).toHaveText("Devuelto parcialmente")
    await expect(
      page.getByRole("button", { name: "Volver", exact: true })
    ).toBeHidden()
  })

  test("el diálogo cabe a 390 px", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const pedido = await pedidoEntregado(page, request, { dosLineas: true })

    await abrirDevolucion(page)
    await expect(unidades(page, pedido.producto)).toBeVisible()

    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(sobra).toBeLessThanOrEqual(0)
  })
})
