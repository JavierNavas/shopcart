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
async function crearPedido(page: Page, request: APIRequestContext) {
  const { producto, variante } = await productoConExistencia(page)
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
    pedido: { cliente: { idUsuario: number; nombre: string } }
  }
  return {
    ...pedido,
    cliente: completo.cliente,
    total: checkout.resumen.total,
    idVariante: variante.idVariante,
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
