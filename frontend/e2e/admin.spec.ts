import { expect, test, type Page } from "@playwright/test"

import { ADMIN, entrar, OPERADOR } from "./ayudas"

const etiqueta = { tag: "@admin" }

const nombreNuevo = (prefijo: string) =>
  `${prefijo} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`

async function abrirCategorias(page: Page) {
  await entrar(page, ADMIN)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto("/panel/categorias")
  await expect(
    page.getByRole("heading", { name: "Categorías", level: 1 })
  ).toBeVisible()
}

const fila = (page: Page, nombre: string) =>
  page.getByRole("row").filter({ hasText: nombre })

async function crearCategoria(page: Page, nombre: string) {
  await page.getByRole("button", { name: "Nueva categoría" }).click()
  await page.getByLabel("Nombre").fill(nombre)
  await page.getByRole("button", { name: "Guardar" }).click()
  await expect(fila(page, nombre)).toBeVisible()
}

test.describe("categorías", etiqueta, () => {
  test("RF-02: crea una categoría y la muestra en la tabla", async ({
    page,
  }) => {
    await abrirCategorias(page)
    const nombre = nombreNuevo("Crear")

    await page.getByRole("button", { name: "Nueva categoría" }).click()
    await page.getByLabel("Nombre").fill(nombre)
    await page.getByLabel("Descripción").fill("Para la prueba")
    await page.getByRole("button", { name: "Guardar" }).click()

    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(fila(page, nombre)).toContainText("Activa")
    await expect(fila(page, nombre)).toContainText("Para la prueba")
  })

  test("RF-02: el nombre es obligatorio", async ({ page }) => {
    await abrirCategorias(page)

    await page.getByRole("button", { name: "Nueva categoría" }).click()
    await page.getByRole("button", { name: "Guardar" }).click()

    await expect(page.getByText("Escribe el nombre")).toBeVisible()
    await expect(page.getByRole("dialog")).toBeVisible()
  })

  test("RF-02: un nombre repetido se marca en su campo y no cierra", async ({
    page,
  }) => {
    await abrirCategorias(page)
    const nombre = nombreNuevo("Repetida")
    await crearCategoria(page, nombre)

    await page.getByRole("button", { name: "Nueva categoría" }).click()
    await page.getByLabel("Nombre").fill(nombre)
    await page.getByRole("button", { name: "Guardar" }).click()

    await expect(
      page.getByText("Ya existe una categoría con ese nombre")
    ).toBeVisible()
    await expect(page.getByLabel("Nombre")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  test("RF-02: edita una categoría con sus datos cargados", async ({
    page,
  }) => {
    await abrirCategorias(page)
    const nombre = nombreNuevo("Editar")
    const nuevo = nombreNuevo("Editada")
    await crearCategoria(page, nombre)

    await page.getByRole("button", { name: `Editar ${nombre}` }).click()
    await expect(page.getByLabel("Nombre")).toHaveValue(nombre)
    await page.getByLabel("Nombre").fill(nuevo)
    await page.getByRole("button", { name: "Guardar" }).click()

    await expect(fila(page, nuevo)).toBeVisible()
    await expect(fila(page, nombre)).toHaveCount(0)
  })

  test("RF-02: desactivar y activar conserva sus datos", async ({ page }) => {
    await abrirCategorias(page)
    const nombre = nombreNuevo("Estado")
    await crearCategoria(page, nombre)

    await page.getByRole("button", { name: `Desactivar ${nombre}` }).click()
    await expect(fila(page, nombre)).toContainText("Inactiva")

    await page.getByRole("button", { name: `Activar ${nombre}` }).click()
    await expect(fila(page, nombre)).toContainText("Activa")
    await expect(fila(page, nombre)).not.toContainText("Inactiva")
  })

  test("RF-02: eliminar pide confirmación", async ({ page }) => {
    await abrirCategorias(page)
    const nombre = nombreNuevo("Eliminar")
    await crearCategoria(page, nombre)

    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await page.getByRole("button", { name: "Cancelar" }).click()
    await expect(fila(page, nombre)).toBeVisible()

    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()
    await expect(fila(page, nombre)).toHaveCount(0)
  })

  test("RF-02: una categoría con productos no se elimina y lo explica", async ({
    page,
  }) => {
    await abrirCategorias(page)
    const conProductos = page
      .getByRole("row")
      .filter({ has: page.getByTestId("con-productos") })
      .first()
    const accion = conProductos.getByRole("button", { name: /^Eliminar / })
    const nombre = (await accion.getAttribute("aria-label"))!.replace(
      "Eliminar ",
      ""
    )

    await accion.click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(
      page.getByText("desactívela en lugar de eliminarla")
    ).toBeVisible()
    await expect(fila(page, nombre)).toBeVisible()
  })

  test("RF-02: una falla al cargar deja reintentar", async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.route("**/api/admin/catalogo/categorias", (ruta) => ruta.abort())
    await page.goto("/panel/categorias")
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/admin/catalogo/categorias")
    await page.getByRole("button", { name: "Reintentar" }).click()

    await expect(page.getByRole("table")).toBeVisible()
  })

  test("RF-01: el operador no ve categorías ni entra por la URL", async ({
    page,
  }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await expect(
      page
        .getByRole("navigation", { name: "Menú del panel" })
        .getByRole("link", { name: "Categorías" })
    ).toHaveCount(0)

    await page.goto("/panel/categorias")

    await expect(
      page.getByRole("heading", { name: "No tienes permiso" })
    ).toBeVisible()
  })

  test("en un teléfono la tabla se lee completa", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await abrirCategorias(page)
    await expect(page.getByRole("row").nth(2)).toBeVisible()

    const recortada = await page
      .getByRole("table")
      .evaluate(
        (tabla) =>
          tabla.parentElement!.scrollWidth - tabla.parentElement!.clientWidth
      )

    expect(recortada).toBeLessThanOrEqual(0)
  })
})
