import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

import { ADMIN, CLIENTE, entrar, OPERADOR } from "./ayudas"

const etiqueta = { tag: "@administracion" }

const unico = () =>
  `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.toUpperCase()

async function encabezados(request: APIRequestContext) {
  const sesion = await request.post("/api/auth/login", { data: ADMIN })
  const { accessToken } = (await sesion.json()) as { accessToken: string }
  return { Authorization: `Bearer ${accessToken}` }
}

async function abrir(page: Page, ruta: string, titulo: string, cuenta = ADMIN) {
  await entrar(page, cuenta)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(ruta)
  await expect(
    page.getByRole("heading", { name: titulo, level: 1 })
  ).toBeVisible()
}

const sinDesborde = async (page: Page) => {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}

const VIGENCIA = {
  vigenteDesde: "2026-01-01T00:00:00-06:00",
  vigenteHasta: "2099-12-31T23:59:59-06:00",
}

async function crearCupon(request: APIRequestContext, datos = {}) {
  const codigo = `E2E${unico()}`.slice(0, 30)
  const respuesta = await request.post("/api/admin/cupones", {
    headers: await encabezados(request),
    data: { codigo, tipo: "PORCENTAJE", valor: 10, ...VIGENCIA, ...datos },
  })
  expect(respuesta.ok()).toBe(true)
  const { cupon } = (await respuesta.json()) as { cupon: { idCupon: number } }
  return { codigo, idCupon: cupon.idCupon }
}

test.describe("bitácora", etiqueta, () => {
  const ruta = "/panel/bitacora"
  const fila = (page: Page, idEntidad: number) =>
    page.getByRole("row").filter({ hasText: `#${idEntidad}` })

  test("RF-09: muestra el cambio con quién, cuándo y los valores", async ({
    page,
    request,
  }) => {
    const { codigo, idCupon } = await crearCupon(request)
    await abrir(page, `${ruta}?modulo=Cupones&accion=CREAR`, "Bitácora")

    const renglon = fila(page, idCupon)
    await expect(renglon).toContainText("Cupones")
    await expect(renglon).toContainText("Crear")
    await expect(renglon).toContainText(/\d{4}, \d{2}:\d{2}/)

    await renglon.getByRole("button", { name: /Ver cambios/ }).click()
    const dialogo = page.getByRole("dialog")
    await expect(dialogo).toContainText("Antes")
    await expect(dialogo).toContainText("Después")
    await expect(dialogo).toContainText(codigo)
  })

  test("RF-09: los filtros viven en la URL y sobreviven a recargar", async ({
    page,
  }) => {
    await abrir(page, ruta, "Bitácora")

    await page.getByRole("combobox", { name: "Filtrar por módulo" }).click()
    await page.getByRole("option", { name: "Catálogo", exact: true }).click()
    await expect(page).toHaveURL(/modulo=Catalogo/)

    await page.getByRole("combobox", { name: "Filtrar por acción" }).click()
    await page.getByRole("option", { name: "Eliminar", exact: true }).click()
    await expect(page).toHaveURL(/accion=ELIMINAR/)

    await page.reload()
    await expect(
      page.getByRole("combobox", { name: "Filtrar por módulo" })
    ).toContainText("Catálogo")
  })

  test("filtra por fechas y dice cuando no hay resultados", async ({
    page,
  }) => {
    await abrir(page, ruta, "Bitácora")
    await expect(page.getByRole("table")).toBeVisible()

    await page.getByLabel("Hasta").fill("2020-01-01")

    await expect(page).toHaveURL(/hasta=2020-01-01/)
    await expect(
      page.getByText("No hay movimientos con esos filtros")
    ).toBeVisible()

    await page.getByRole("button", { name: "Limpiar filtros" }).click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("una URL inválida se ignora", async ({ page }) => {
    await abrir(
      page,
      `${ruta}?modulo=Nada&accion=X&desde=ayer&page=-1`,
      "Bitácora"
    )

    await expect(page.getByRole("table")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Limpiar filtros" })
    ).toBeHidden()
  })

  test("el operador no entra", async ({ page }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    await expect(page.getByText("No tienes permiso")).toBeVisible()
  })

  test("el cliente no entra", async ({ page }) => {
    await entrar(page, CLIENTE)
    await expect(page).not.toHaveURL(/\/entrar/)
    await page.goto(ruta)
    await expect(
      page.getByRole("heading", { name: "Bitácora", level: 1 })
    ).toBeHidden()
  })

  test("si falla la carga ofrece reintentar", async ({ page }) => {
    let fallar = true
    await page.route(/\/api\/admin\/bitacora/, (ruta) =>
      fallar
        ? ruta.fulfill({ status: 503, json: { error: { message: "Caído" } } })
        : ruta.fallback()
    )
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    const reintentar = page.getByRole("button", { name: "Reintentar" })
    await expect(reintentar).toBeVisible({ timeout: 15_000 })

    fallar = false
    await reintentar.click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("cabe sin desborde a 390 px", async ({ page, request }) => {
    const { idCupon } = await crearCupon(request)
    await page.setViewportSize({ width: 390, height: 844 })
    await abrir(page, `${ruta}?modulo=Cupones`, "Bitácora")

    await expect(fila(page, idCupon)).toBeVisible()
    await sinDesborde(page)

    await fila(page, idCupon)
      .getByRole("button", { name: /Ver cambios/ })
      .click()
    await expect(page.getByRole("dialog")).toContainText("Después")
    await sinDesborde(page)
  })
})
