import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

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

test.describe("productos", etiqueta, () => {
  async function tokenAdmin(request: APIRequestContext) {
    const sesion = await request.post("/api/auth/login", { data: ADMIN })
    return ((await sesion.json()) as { accessToken: string }).accessToken
  }

  /** Producto propio de la prueba: no toca los que usan la tienda y el carrito. */
  async function crearProducto(request: APIRequestContext, activo = true) {
    const nombre = nombreNuevo("Producto")
    const headers = { Authorization: `Bearer ${await tokenAdmin(request)}` }
    const respuesta = await request.post("/api/admin/catalogo/productos", {
      headers,
      data: {
        idCategoria: 1,
        nombre,
        variantes: [
          {
            sku: `E2E-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
            precio: 100,
          },
        ],
      },
    })
    expect(respuesta.ok()).toBe(true)
    const { producto } = (await respuesta.json()) as {
      producto: { idProducto: number; idCategoria: number }
    }
    if (!activo) {
      const cambio = await request.put(
        `/api/admin/catalogo/productos/${producto.idProducto}`,
        {
          headers,
          data: { idCategoria: 1, nombre, activo: false },
        }
      )
      expect(cambio.ok()).toBe(true)
    }
    return { ...producto, nombre }
  }

  async function abrirProductos(page: Page, consulta = "") {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(`/panel/productos${consulta}`)
    await expect(
      page.getByRole("heading", { name: "Productos", level: 1 })
    ).toBeVisible()
  }

  const buscar = async (page: Page, texto: string) => {
    await page.getByLabel("Buscar productos").fill(texto)
    await page.getByLabel("Buscar productos").press("Enter")
  }

  test("RF-02: la página y el orden viven en la URL", async ({ page }) => {
    await abrirProductos(page)
    await expect(page.getByText(/^1 a 20 de \d+$/)).toBeVisible()

    await page.getByRole("button", { name: "Página siguiente" }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByText(/^21 a 40 de \d+$/)).toBeVisible()

    await page.getByRole("button", { name: "Ordenar por Precio" }).click()
    await expect(page).toHaveURL(/sort=precio/)
    await expect(page).not.toHaveURL(/page=/)
    await expect(
      page.getByRole("columnheader", { name: "Precio" })
    ).toHaveAttribute("aria-sort", "ascending")

    await page.reload()
    await expect(
      page.getByRole("columnheader", { name: "Precio" })
    ).toHaveAttribute("aria-sort", "ascending")
  })

  test("RF-02: el orden lo aplica el servidor", async ({ page }) => {
    await abrirProductos(page, "?sort=precio&order=desc")
    await expect(page.getByRole("row").nth(2)).toBeVisible()

    const precios = await page.getByTestId("precio-desde").allTextContents()
    const numeros = precios.map((p) => Number(p.replace(/[Q,]/g, "")))

    expect(numeros).toEqual([...numeros].sort((a, b) => b - a))
  })

  test("RF-02: busca por nombre y deja limpiar", async ({ page, request }) => {
    const { nombre } = await crearProducto(request)
    await abrirProductos(page)

    await buscar(page, nombre)

    await expect(page).toHaveURL(/q=/)
    await expect(page.getByRole("row")).toHaveCount(2)
    await expect(fila(page, nombre)).toBeVisible()

    await buscar(page, "zzz-no-existe-zzz")
    await expect(
      page.getByText("No hay productos con esos filtros")
    ).toBeVisible()
  })

  test("RF-02: filtra por categoría y sobrevive a recargar", async ({
    page,
  }) => {
    await abrirProductos(page)

    await page.getByRole("combobox", { name: "Filtrar por categoría" }).click()
    await page.getByRole("option", { name: "Calzado", exact: true }).click()

    await expect(page).toHaveURL(/categoria=\d+/)
    await page.reload()
    await expect(page.getByRole("row").nth(1)).toContainText("Calzado")
    await expect(
      page.getByRole("combobox", { name: "Filtrar por categoría" })
    ).toHaveText(/Calzado/)
  })

  test("RF-02: filtros inválidos en la URL se ignoran", async ({ page }) => {
    await abrirProductos(page, "?categoria=abc&sort=x&order=y&page=z")

    await expect(page.getByText(/^1 a 20 de \d+$/)).toBeVisible()
  })

  test("RF-02: el administrador también ve los productos inactivos", async ({
    page,
    request,
  }) => {
    const { nombre } = await crearProducto(request, false)
    await abrirProductos(page)

    await buscar(page, nombre)

    await expect(fila(page, nombre)).toContainText("Inactivo")
  })

  test("RF-02: eliminar pide confirmación y borra un producto sin ventas", async ({
    page,
    request,
  }) => {
    const { nombre } = await crearProducto(request)
    await abrirProductos(page)
    await buscar(page, nombre)

    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await expect(page.getByRole("alertdialog")).toContainText("se desactivará")
    await page.getByRole("button", { name: "Cancelar" }).click()
    await expect(fila(page, nombre)).toBeVisible()

    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(page.getByText("Producto eliminado")).toBeVisible()
    await expect(fila(page, nombre)).toHaveCount(0)
  })

  test("RF-02: con ventas avisa que se desactivó, no que se borró", async ({
    page,
    request,
  }) => {
    const { nombre } = await crearProducto(request)
    await abrirProductos(page)
    await buscar(page, nombre)
    await page.route("**/api/admin/catalogo/productos/*", async (ruta) => {
      if (ruta.request().method() !== "DELETE") return ruta.fallback()
      await ruta.fulfill({ json: { accion: "DESACTIVADO" } })
    })

    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(page.getByText("Producto desactivado")).toBeVisible()
    await expect(page.getByText("Producto eliminado")).toBeHidden()
  })

  test("RF-02: una falla al cargar deja reintentar", async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.route("**/api/admin/catalogo/productos?*", (ruta) =>
      ruta.abort()
    )
    await page.goto("/panel/productos")
    await expect(page.getByText("No se pudo cargar")).toBeVisible()

    await page.unroute("**/api/admin/catalogo/productos?*")
    await page.getByRole("button", { name: "Reintentar" }).click()

    await expect(page.getByRole("table")).toBeVisible()
  })

  test("RF-01: el operador no entra a productos por la URL", async ({
    page,
  }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)

    await page.goto("/panel/productos")

    await expect(
      page.getByRole("heading", { name: "No tienes permiso" })
    ).toBeVisible()
  })

  for (const ancho of [390, 820, 1024]) {
    test(`a ${ancho} px la tabla se lee completa`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 844 })
      await abrirProductos(page)
      await expect(page.getByRole("row").nth(5)).toBeVisible()

      const recortada = await page
        .getByRole("table")
        .evaluate(
          (tabla) =>
            tabla.parentElement!.scrollWidth - tabla.parentElement!.clientWidth
        )

      expect(recortada).toBeLessThanOrEqual(0)
    })
  }
})

test.describe("formulario de producto", etiqueta, () => {
  async function abrirNuevo(page: Page) {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto("/panel/productos")
    await page.getByRole("link", { name: "Nuevo producto" }).click()
    await expect(
      page.getByRole("heading", { name: "Nuevo producto", level: 1 })
    ).toBeVisible()
  }

  const elegirCategoria = async (page: Page) => {
    await page.getByRole("combobox", { name: "Categoría" }).click()
    await page.getByRole("option", { name: "Ropa", exact: true }).click()
  }

  const skuNuevo = () => `E2E-${Date.now()}-${Math.floor(Math.random() * 1e6)}`

  async function llenarMinimo(page: Page, nombre: string, sku: string) {
    await elegirCategoria(page)
    await page.getByLabel("Nombre del producto").fill(nombre)
    await page.getByLabel("SKU").fill(sku)
    await page.getByLabel("Precio").fill("150.50")
  }

  const guardar = (page: Page) =>
    page.getByRole("button", { name: "Guardar" }).click()

  test("RF-02: crea un producto con dos variantes y atributos", async ({
    page,
  }) => {
    await abrirNuevo(page)
    const nombre = nombreNuevo("Nuevo")
    await elegirCategoria(page)
    await page.getByLabel("Nombre del producto").fill(nombre)
    await page.getByLabel("Descripción").fill("Creado en la prueba")

    const primera = page.getByRole("group", { name: "Variante 1" })
    await primera.getByLabel("SKU").fill(skuNuevo())
    await primera.getByLabel("Precio").fill("150.50")
    await primera.getByLabel("Existencia inicial").fill("7")
    await primera.getByRole("button", { name: "Agregar atributo" }).click()
    await primera.getByLabel("Atributo").fill("Talla")
    await primera.getByLabel("Valor").fill("M")

    await page.getByRole("button", { name: "Agregar variante" }).click()
    const segunda = page.getByRole("group", { name: "Variante 2" })
    await segunda.getByLabel("SKU").fill(skuNuevo())
    await segunda.getByLabel("Precio").fill("175")
    await segunda.getByRole("button", { name: "Agregar atributo" }).click()
    await segunda.getByLabel("Atributo").fill("Talla")
    await segunda.getByLabel("Valor").fill("L")

    await guardar(page)

    await expect(page).toHaveURL(/\/panel\/productos\/\d+$/)
    await expect(page.getByLabel("Nombre del producto")).toHaveValue(nombre)

    await page.goto("/panel/productos")
    await page.getByLabel("Buscar productos").fill(nombre)
    await page.getByLabel("Buscar productos").press("Enter")
    await expect(fila(page, nombre)).toContainText("Q150.50 a Q175.00")
  })

  test("RF-02: señala cada dato faltante en su campo", async ({ page }) => {
    await abrirNuevo(page)

    await guardar(page)

    await expect(page.getByText("Elige una categoría")).toBeVisible()
    await expect(page.getByText("Escribe el nombre")).toBeVisible()
    await expect(page.getByText("Escribe el SKU")).toBeVisible()
    await expect(page.getByText("Escribe el precio")).toBeVisible()
    await expect(page).toHaveURL(/\/panel\/productos\/nuevo$/)
  })

  test("RF-02: un SKU que ya existe se marca en su campo", async ({ page }) => {
    await abrirNuevo(page)
    const sku = skuNuevo()
    await llenarMinimo(page, nombreNuevo("Primero"), sku)
    await guardar(page)
    await expect(page).toHaveURL(/\/panel\/productos\/\d+$/)

    await page.goto("/panel/productos/nuevo")
    await llenarMinimo(page, nombreNuevo("Segundo"), sku)
    await guardar(page)

    await expect(
      page.getByText("Ya existe una variante con ese SKU")
    ).toBeVisible()
    await expect(page.getByLabel("SKU")).toHaveAttribute("aria-invalid", "true")
  })

  test("RF-02: no deja quitar la única variante", async ({ page }) => {
    await abrirNuevo(page)
    await expect(
      page.getByRole("button", { name: "Quitar variante 1" })
    ).toHaveCount(0)

    await page.getByRole("button", { name: "Agregar variante" }).click()
    await page.getByRole("button", { name: "Quitar variante 2" }).click()

    await expect(page.getByRole("group", { name: "Variante 2" })).toHaveCount(0)
  })

  test("RF-02: edita datos e imágenes, y desactivar lo saca de la tienda", async ({
    page,
  }) => {
    await abrirNuevo(page)
    const nombre = nombreNuevo("Editar")
    const nuevo = nombreNuevo("Editado")
    await llenarMinimo(page, nombre, skuNuevo())
    await guardar(page)
    await expect(page).toHaveURL(/\/panel\/productos\/\d+$/)
    const id = new URL(page.url()).pathname.split("/").pop()

    await page.getByLabel("Nombre del producto").fill(nuevo)
    await page.getByRole("button", { name: "Agregar imagen" }).click()
    await page.getByLabel("Imagen 1").fill("/catalogo/ropa.svg")
    await page.getByRole("checkbox", { name: "Activo" }).click()
    await guardar(page)
    await expect(page.getByText("Producto guardado")).toBeVisible()

    await page.reload()
    await expect(page.getByLabel("Nombre del producto")).toHaveValue(nuevo)
    await expect(page.getByLabel("Imagen 1")).toHaveValue("/catalogo/ropa.svg")
    await expect(
      page.getByRole("checkbox", { name: "Activo" })
    ).not.toBeChecked()

    const tienda = await page.request.get(`/api/catalogo/productos/${id}`)
    expect(tienda.status()).toBe(404)
  })

  test("RF-02: la tabla lleva a editar", async ({ page }) => {
    await abrirNuevo(page)
    const nombre = nombreNuevo("Enlace")
    await llenarMinimo(page, nombre, skuNuevo())
    await guardar(page)
    await expect(page).toHaveURL(/\/panel\/productos\/\d+$/)

    await page.goto("/panel/productos")
    await page.getByLabel("Buscar productos").fill(nombre)
    await page.getByLabel("Buscar productos").press("Enter")
    await page.getByRole("link", { name: `Editar ${nombre}` }).click()

    await expect(page.getByLabel("Nombre del producto")).toHaveValue(nombre)
  })

  test("RF-02: un id inválido o inexistente no muestra nada", async ({
    page,
  }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)

    for (const ruta of ["/panel/productos/999999", "/panel/productos/abc"]) {
      await page.goto(ruta)
      await expect(page.getByText("Este producto no existe")).toBeVisible()
    }
  })

  test("RF-01: el operador no entra al formulario por la URL", async ({
    page,
  }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)

    await page.goto("/panel/productos/nuevo")

    await expect(
      page.getByRole("heading", { name: "No tienes permiso" })
    ).toBeVisible()
  })

  test("el formulario cabe en un teléfono", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await abrirNuevo(page)
    await page.getByRole("button", { name: "Agregar atributo" }).click()

    const desborde = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )

    expect(desborde).toBeLessThanOrEqual(0)
  })
})
