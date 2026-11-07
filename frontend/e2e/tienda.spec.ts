import { expect, test, type Page } from "@playwright/test"

const productos = (page: Page) =>
  page.getByRole("list", { name: "Productos" }).getByRole("listitem")

const SEMILLAS_EN_CATALOGO = 108

/**
 * Las pruebas del panel crean productos en Ropa mientras estas corren: el total
 * general solo puede crecer. Los conteos exactos se hacen en Calzado.
 */
async function esperarCatalogoCompleto(page: Page) {
  // La URL cambia antes de pintar, y las tarjetas de la portada dicen lo mismo.
  await expect(
    page.getByRole("heading", { name: "Productos", level: 1 })
  ).toBeVisible()
  const total = page.getByText(/^\d+ productos$/)
  await expect
    .poll(async () => parseInt((await total.textContent()) ?? "0"))
    .toBeGreaterThanOrEqual(SEMILLAS_EN_CATALOGO)
}

async function idCalzado(page: Page) {
  const respuesta = await page.request.get("/api/catalogo/categorias")
  const { items } = (await respuesta.json()) as {
    items: { idCategoria: number; nombre: string }[]
  }
  return items.find((c) => c.nombre === "Calzado")!.idCategoria
}

const precios = async (page: Page) =>
  (await productos(page).getByTestId("precio").allTextContents()).map((t) =>
    Number(t.replace(/[^\d.]/g, ""))
  )

interface VariantePublica {
  disponible: boolean
}

/** Busca por el API un producto con una variante agotada y al menos dos con existencia. */
async function productoConAgotada(page: Page): Promise<number> {
  const lista = await page.request.get("/api/catalogo/productos?pageSize=100")
  const { items } = (await lista.json()) as {
    items: { idProducto: number }[]
  }
  for (const { idProducto } of items) {
    const respuesta = await page.request.get(
      `/api/catalogo/productos/${idProducto}`
    )
    const { producto } = (await respuesta.json()) as {
      producto: { variantes: VariantePublica[] }
    }
    const conExistencia = producto.variantes.filter((v) => v.disponible)
    if (conExistencia.length === 2) return idProducto
  }
  throw new Error("Las semillas no tienen un producto con variante agotada")
}

test.describe("catálogo", { tag: "@tienda" }, () => {
  test("de la portada se llega al catálogo paginado", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("link", { name: "Ver productos" }).click()

    await expect(page).toHaveURL("/productos")
    await esperarCatalogoCompleto(page)
    await expect(productos(page)).toHaveCount(12)
  })

  test("la portada lleva a una categoría", async ({ page }) => {
    await page.goto("/")
    await page
      .getByRole("navigation", { name: "Comprar por categoría" })
      .getByRole("link", { name: /Calzado/ })
      .click()

    await expect(page).toHaveURL(/\/productos\?categoria=\d+/)
    // La URL cambia antes de pintar: la portada también muestra este texto.
    await expect(
      page.getByRole("heading", { name: "Productos", exact: true })
    ).toBeVisible()
    await expect(page.getByText("18 productos")).toBeVisible()
  })

  test("todas las imágenes son locales", async ({ page }) => {
    const externas: string[] = []
    page.on("request", (r) => {
      const url = new URL(r.url())
      if (r.resourceType() === "image" && url.hostname !== "localhost") {
        externas.push(r.url())
      }
    })

    await page.goto("/productos")
    await expect(productos(page)).toHaveCount(12)

    const imagen = productos(page).first().getByRole("img")
    await expect(imagen).toHaveAttribute("src", /^\/catalogo\//)
    await expect
      .poll(() => imagen.evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0)
    expect(externas).toEqual([])
  })

  test("buscar desde el encabezado filtra y sobrevive a recargar", async ({
    page,
  }) => {
    await page.goto("/")
    const buscador = page.getByRole("searchbox", { name: "Buscar productos" })
    await buscador.fill("Licuadora")
    await buscador.press("Enter")

    await expect(page).toHaveURL("/productos?q=Licuadora")
    await expect(productos(page)).toHaveCount(3)
    await expect(productos(page).first()).toContainText("Licuadora")

    await page.reload()

    await expect(productos(page)).toHaveCount(3)
    await expect(buscador).toHaveValue("Licuadora")
  })

  test("sin resultados ofrece limpiar los filtros", async ({ page }) => {
    await page.goto("/productos?q=noexisteesto")

    await expect(
      page.getByText("No encontramos productos con esos filtros")
    ).toBeVisible()

    await page.getByRole("button", { name: "Limpiar filtros" }).click()

    await expect(page).toHaveURL("/productos")
    await esperarCatalogoCompleto(page)
  })

  test("elegir una categoría vuelve a la primera página", async ({ page }) => {
    await page.goto("/productos?page=3")
    await page
      .getByRole("navigation", { name: "Categorías" })
      .getByRole("link", { name: /Calzado/ })
      .click()

    await expect(page.getByText("18 productos")).toBeVisible()
    expect(new URL(page.url()).searchParams.has("page")).toBe(false)
    await expect(
      page
        .getByRole("navigation", { name: "Categorías" })
        .getByRole("link", { name: /Calzado/ })
    ).toHaveAttribute("aria-current", "true")
  })

  test("ordena por precio", async ({ page }) => {
    await page.goto("/productos")
    await page.getByRole("combobox", { name: "Ordenar por" }).click()
    await page.getByRole("option", { name: "Menor precio" }).click()

    await expect(page).toHaveURL("/productos?orden=precio-asc")
    await expect.poll(() => precios(page).then((p) => p[0])).toBeLessThan(100)
    const lista = await precios(page)
    expect(lista).toEqual([...lista].sort((a, b) => a - b))
  })

  test("filtra por rango de precio", async ({ page }) => {
    await page.goto("/productos")
    await page.getByLabel("Precio mínimo").fill("500")
    await page.getByLabel("Precio máximo").fill("600")
    await page.getByRole("button", { name: "Aplicar precio" }).click()

    await expect(page).toHaveURL("/productos?precioMin=500&precioMax=600")
    await expect
      .poll(async () => (await precios(page)).every((p) => p >= 500))
      .toBe(true)
    expect((await precios(page)).every((p) => p <= 600)).toBe(true)
  })

  test("un rango invertido avisa y no filtra", async ({ page }) => {
    await page.goto("/productos")
    await page.getByLabel("Precio mínimo").fill("600")
    await page.getByLabel("Precio máximo").fill("500")
    await page.getByRole("button", { name: "Aplicar precio" }).click()

    await expect(
      page.getByText("El mínimo no puede ser mayor que el máximo")
    ).toBeVisible()
    await expect(page).toHaveURL("/productos")
  })

  test("un monto fuera de rango avisa y no filtra", async ({ page }) => {
    await page.goto("/productos")
    await page.getByLabel("Precio máximo").fill("2000000000")
    await page.getByRole("button", { name: "Aplicar precio" }).click()

    await expect(page.getByText("Escribe montos válidos")).toBeVisible()
    await expect(page).toHaveURL("/productos")
  })

  test("un monto mal escrito avisa y conserva el filtro", async ({ page }) => {
    await page.goto("/productos?precioMin=100")
    const minimo = page.getByLabel("Precio mínimo")
    await minimo.clear()
    await minimo.pressSequentially("1e")
    await page.getByRole("button", { name: "Aplicar precio" }).click()

    await expect(page.getByText("Escribe montos válidos")).toBeVisible()
    await expect(page).toHaveURL("/productos?precioMin=100")
  })

  test("si fallan las categorías, se puede reintentar", async ({ page }) => {
    let fallar = true
    await page.route("**/api/catalogo/categorias", (ruta) =>
      fallar ? ruta.fulfill({ status: 503, json: {} }) : ruta.continue()
    )

    await page.goto("/productos")
    const aside = page.getByRole("complementary", { name: "Filtros" })
    await expect(aside.getByText("No se pudieron cargar")).toBeVisible()

    fallar = false
    await aside.getByRole("button", { name: "Reintentar" }).click()

    await expect(aside.getByRole("link", { name: /Calzado/ })).toBeVisible()
  })

  test("cambiar de página vuelve al inicio de la lista", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/productos")
    await expect(productos(page)).toHaveCount(12)
    const siguiente = page.getByRole("link", { name: "Página siguiente" })
    await siguiente.scrollIntoViewIfNeeded()

    await siguiente.click()

    await expect(page).toHaveURL("/productos?page=2")
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  })

  test("filtra solo lo disponible", async ({ page }) => {
    await page.goto("/productos")
    const casilla = page.getByRole("checkbox", { name: "Solo disponibles" })
    await casilla.click()

    await expect(page).toHaveURL("/productos?disponibles=1")
    await expect(casilla).toBeChecked()
    await expect(productos(page).getByText("Agotado")).toHaveCount(0)
  })

  test("pagina, y atrás del navegador regresa", async ({ page }) => {
    await page.goto("/productos")
    const primero = await productos(page).first().textContent()

    await page.getByRole("link", { name: "Página siguiente" }).click()

    await expect(page).toHaveURL("/productos?page=2")
    await expect(productos(page).first()).not.toHaveText(primero ?? "")

    await page.reload()
    await expect(productos(page)).toHaveCount(12)

    await page.goBack()
    await expect(page).toHaveURL("/productos")
    await expect(productos(page).first()).toHaveText(primero ?? "")
  })

  test("parámetros inválidos en la URL no rompen la página", async ({
    page,
  }) => {
    await page.goto("/productos?page=abc&orden=x&categoria=z&precioMin=-1")

    await esperarCatalogoCompleto(page)
  })

  test("una página que no existe lleva a la última", async ({ page }) => {
    const categoria = await idCalzado(page)

    await page.goto(`/productos?categoria=${categoria}&page=999`)

    await expect(page).toHaveURL(`/productos?categoria=${categoria}&page=2`)
    await expect(productos(page)).toHaveCount(6)
  })

  test("si el API falla, reintentar recupera la lista", async ({ page }) => {
    let fallar = true
    await page.route("**/api/catalogo/productos?*", (ruta) =>
      fallar ? ruta.fulfill({ status: 503, json: {} }) : ruta.continue()
    )

    await page.goto("/productos")
    const reintentar = page.getByRole("button", { name: "Reintentar" })
    await expect(reintentar).toBeVisible()

    fallar = false
    await reintentar.click()

    await expect(productos(page)).toHaveCount(12)
  })

  test("en móvil los filtros van en un panel, sin desborde", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/productos")
    await expect(productos(page)).toHaveCount(12)

    const ancho = await page.evaluate(
      () => document.documentElement.scrollWidth
    )
    expect(ancho).toBeLessThanOrEqual(390)
    await expect(page.getByLabel("Precio mínimo")).toBeHidden()

    await page.getByRole("button", { name: "Filtros" }).click()
    await page
      .getByRole("dialog")
      .getByRole("link", { name: /Calzado/ })
      .click()

    await expect(page.getByText("18 productos")).toBeVisible()
    await expect(page.getByRole("dialog")).toBeHidden()
  })
})

test.describe("detalle", { tag: "@tienda" }, () => {
  test("se abre desde el catálogo y regresa con los filtros", async ({
    page,
  }) => {
    await page.goto("/productos?q=Licuadora")
    await productos(page).first().getByRole("link").click()

    await expect(page).toHaveURL(/\/productos\/\d+/)
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Licuadora"
    )

    await page.getByRole("link", { name: "Volver al catálogo" }).click()

    await expect(page).toHaveURL("/productos?q=Licuadora")
  })

  test("elegir otra variante cambia el precio, y la agotada no se puede elegir", async ({
    page,
  }) => {
    const id = await productoConAgotada(page)
    await page.goto(`/productos/${id}`)

    const opciones = page.getByRole("group", { name: "Elige una opción" })
    const agotada = opciones.getByRole("button", { name: /Agotado/ })
    await expect(agotada).toBeDisabled()

    const libres = opciones.getByRole("button", { disabled: false })
    await expect(libres).toHaveCount(2)
    await expect(libres.first()).toHaveAttribute("aria-pressed", "true")

    const precio = page.getByTestId("precio")
    const antes = await precio.textContent()
    await libres.last().click()

    await expect(libres.last()).toHaveAttribute("aria-pressed", "true")
    await expect(precio).not.toHaveText(antes ?? "")
  })

  test("si falla una recarga en segundo plano, la ficha sigue visible", async ({
    page,
  }) => {
    await page.clock.install()
    await page.goto("/productos?q=Licuadora")
    await productos(page).first().getByRole("link").click()
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Licuadora"
    )
    await page.getByRole("link", { name: "Volver al catálogo" }).click()
    await expect(productos(page)).toHaveCount(3)

    let fallas = 0
    await page.route("**/api/catalogo/productos/*", (ruta) => {
      fallas += 1
      return ruta.fulfill({ status: 503, json: {} })
    })
    await page.clock.fastForward(60_000)
    await page.goBack()

    await expect.poll(() => fallas).toBe(2)
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Licuadora"
    )
    await expect(page.getByText("No se pudo cargar")).toBeHidden()
  })

  for (const [caso, ruta] of [
    ["inexistente", "/productos/99999"],
    ["no numérico", "/productos/abc"],
    ["gigante", "/productos/99999999999999"],
  ]) {
    test(`un id ${caso} muestra que no existe`, async ({ page }) => {
      await page.goto(ruta)

      await expect(
        page.getByRole("heading", { name: "Este producto no existe" })
      ).toBeVisible()
      await expect(
        page.getByRole("link", { name: "Ver productos" })
      ).toBeVisible()
    })
  }
})
