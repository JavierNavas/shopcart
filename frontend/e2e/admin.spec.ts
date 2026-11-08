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

async function tokenAdmin(request: APIRequestContext) {
  const sesion = await request.post("/api/auth/login", { data: ADMIN })
  return ((await sesion.json()) as { accessToken: string }).accessToken
}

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
          data: { idCategoria: 1, nombre, activo: false, versionEdicion: 1 },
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
    const lista = page.getByRole("combobox", { name: "Categoría" })
    await lista.click()
    // Base UI descarta el clic que no reconoce como pulsación completa sobre la opción.
    await expect(async () => {
      await page
        .getByRole("option", { name: "Ropa", exact: true })
        .click({ timeout: 2000 })
      await expect(lista).toContainText("Ropa", { timeout: 500 })
    }).toPass()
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

    await page.goto("/panel/productos/1")
    await expect(
      page.getByRole("heading", { name: "No tienes permiso" })
    ).toBeVisible()
  })

  const responderConDetalles = (
    page: Page,
    details: { campo: string; mensaje: string }[]
  ) =>
    page.route("**/api/admin/catalogo/productos", async (ruta) => {
      if (ruta.request().method() !== "POST") return ruta.fallback()
      await ruta.fulfill({
        status: 400,
        json: {
          error: { code: "VALIDACION", message: "Datos inválidos", details },
        },
      })
    })

  test("RF-02: un rechazo del API sobre una imagen se ve en su campo", async ({
    page,
  }) => {
    await abrirNuevo(page)
    await llenarMinimo(page, nombreNuevo("Rechazo"), skuNuevo())
    await page.getByRole("button", { name: "Agregar imagen" }).click()
    await page.getByLabel("Imagen 1").fill("/catalogo/ropa.svg")
    await responderConDetalles(page, [
      { campo: "body.imagenes.0", mensaje: "Imagen rechazada" },
    ])

    await guardar(page)

    await expect(page.getByText("Imagen rechazada")).toBeVisible()
    await expect(page.getByLabel("Imagen 1")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  test("RF-02: un rechazo del API sin campo en pantalla no se pierde", async ({
    page,
  }) => {
    await abrirNuevo(page)
    await llenarMinimo(page, nombreNuevo("Rechazo"), skuNuevo())
    await responderConDetalles(page, [
      { campo: "body.variantes.0.atributos.Talla", mensaje: "Muy largo" },
    ])

    await guardar(page)

    await expect(page.getByRole("alert")).toContainText("Datos inválidos")
  })

  test("RF-02: el tope de atributos y variantes se ve antes de guardar", async ({
    page,
  }) => {
    await abrirNuevo(page)
    const agregarAtributo = page.getByRole("button", {
      name: "Agregar atributo",
    })
    for (let i = 0; i < 20; i++) await agregarAtributo.click()
    await expect(agregarAtributo).toBeHidden()

    const agregarVariante = page.getByRole("button", {
      name: "Agregar variante",
    })
    for (let i = 1; i < 100; i++) await agregarVariante.click()
    await expect(agregarVariante).toBeHidden()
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

test.describe("variantes de un producto existente", etiqueta, () => {
  const skuNuevo = () => `E2E-${Date.now()}-${Math.floor(Math.random() * 1e6)}`

  interface VarianteApi {
    idVariante: number
    sku: string
    precio: number
    activa: boolean
  }

  /** Producto propio de la prueba, con una variante Talla M a Q100.00. */
  async function crearProducto(request: APIRequestContext) {
    const sku = skuNuevo()
    const headers = { Authorization: `Bearer ${await tokenAdmin(request)}` }
    const respuesta = await request.post("/api/admin/catalogo/productos", {
      headers,
      data: {
        idCategoria: 1,
        nombre: nombreNuevo("Variantes"),
        variantes: [
          {
            sku,
            precio: 100,
            existenciaInicial: 4,
            atributos: { Talla: "M" },
          },
        ],
      },
    })
    expect(respuesta.ok()).toBe(true)
    const { producto } = (await respuesta.json()) as {
      producto: { idProducto: number; variantes: VarianteApi[] }
    }
    return { ...producto, sku, headers }
  }

  async function abrir(page: Page, idProducto: number) {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(`/panel/productos/${idProducto}`)
    await expect(
      page.getByRole("heading", { name: "Variantes", level: 2 })
    ).toBeVisible()
  }

  async function varianteActual(
    request: APIRequestContext,
    idProducto: number,
    headers: Record<string, string>
  ) {
    const respuesta = await request.get(
      `/api/admin/catalogo/productos/${idProducto}`,
      { headers }
    )
    const { producto } = (await respuesta.json()) as {
      producto: { variantes: VarianteApi[] }
    }
    return producto.variantes[0]
  }

  const cambiarPrecio = async (page: Page, sku: string, precio: string) => {
    await page.getByRole("button", { name: `Cambiar precio de ${sku}` }).click()
    await page.getByRole("dialog").getByLabel("Precio").fill(precio)
    await page.getByRole("button", { name: "Guardar" }).click()
  }

  test("RF-02: muestra cada variante con su SKU, atributos y existencia", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)

    await abrir(page, idProducto)

    const linea = fila(page, sku)
    await expect(linea).toContainText("Talla: M")
    await expect(linea).toContainText("Q100.00")
    await expect(linea).toContainText("4")
    await expect(linea).toContainText("Activa")
  })

  test("RF-02: cambia el precio, avisa de los pedidos y no deja tocar el SKU", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)

    await page.getByRole("button", { name: `Cambiar precio de ${sku}` }).click()
    const dialogo = page.getByRole("dialog")
    await expect(dialogo).toContainText("pedidos ya hechos")
    await expect(dialogo).toContainText(sku)
    await expect(dialogo.getByLabel("SKU")).toHaveCount(0)
    await expect(dialogo.getByLabel("Precio")).toHaveValue("100.00")
    await dialogo.getByLabel("Precio").fill("120.50")
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo).toBeHidden()
    await expect(fila(page, sku)).toContainText("Q120.50")
    const tienda = await page.request.get(
      `/api/catalogo/productos/${idProducto}`
    )
    const { producto } = (await tienda.json()) as {
      producto: { variantes: { precio: number }[] }
    }
    expect(producto.variantes[0].precio).toBe(120.5)
  })

  test("RF-02: un precio inválido se avisa y el diálogo sigue abierto", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)

    await cambiarPrecio(page, sku, "12.345")

    await expect(
      page.getByText("Escribe un monto con máximo 2 decimales")
    ).toBeVisible()
    await expect(page.getByRole("dialog")).toBeVisible()
  })

  test("RF-02: desactivar la saca de la tienda y activarla la devuelve", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)
    const enTienda = async () => {
      const respuesta = await page.request.get(
        `/api/catalogo/productos/${idProducto}`
      )
      const { producto } = (await respuesta.json()) as {
        producto: { variantes: unknown[] }
      }
      return producto.variantes.length
    }

    await page.getByRole("button", { name: `Desactivar ${sku}` }).click()
    await expect(fila(page, sku)).toContainText("Inactiva")
    expect(await enTienda()).toBe(0)

    await page.getByRole("button", { name: `Activar ${sku}` }).click()
    await expect(fila(page, sku)).not.toContainText("Inactiva")
    expect(await enTienda()).toBe(1)
  })

  test("RF-02: desactivar desde una pestaña vieja no revierte un precio nuevo", async ({
    page,
    request,
  }) => {
    const { idProducto, sku, variantes, headers } = await crearProducto(request)
    await abrir(page, idProducto)
    await expect(fila(page, sku)).toContainText("Q100.00")

    const cambio = await request.put(
      `/api/admin/catalogo/variantes/${variantes[0].idVariante}`,
      { headers, data: { precio: 250, activa: true, versionEdicion: 1 } }
    )
    expect(cambio.ok()).toBe(true)
    await page.getByRole("button", { name: `Desactivar ${sku}` }).click()
    await expect(fila(page, sku)).toContainText("Inactiva")

    const variante = await varianteActual(request, idProducto, headers)
    expect(variante).toMatchObject({ precio: 250, activa: false })
  })

  test("RF-02: cambiar el precio desde una pestaña vieja se rechaza y deja reintentar", async ({
    page,
    request,
  }) => {
    const { idProducto, sku, variantes, headers } = await crearProducto(request)
    await abrir(page, idProducto)
    await expect(fila(page, sku)).toContainText("Activa")

    const cambio = await request.put(
      `/api/admin/catalogo/variantes/${variantes[0].idVariante}`,
      { headers, data: { precio: 100, activa: false, versionEdicion: 1 } }
    )
    expect(cambio.ok()).toBe(true)
    await cambiarPrecio(page, sku, "130")
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
      "Otra persona cambió este dato"
    )
    expect(await varianteActual(request, idProducto, headers)).toMatchObject({
      precio: 100,
      activa: false,
    })

    await page.getByRole("button", { name: "Cargar lo más reciente" }).click()
    await expect(page.getByRole("dialog").getByLabel("Precio")).toHaveValue(
      "100.00"
    )
    await page.getByRole("dialog").getByLabel("Precio").fill("130")
    await page.getByRole("button", { name: "Guardar" }).click()
    await expect(fila(page, sku)).toContainText("Q130.00")

    const variante = await varianteActual(request, idProducto, headers)
    expect(variante).toMatchObject({ precio: 130, activa: false })
  })

  test("RF-02: si otra persona guardó el producto, avisa y carga lo más reciente", async ({
    page,
    request,
  }) => {
    const { idProducto, headers } = await crearProducto(request)
    await abrir(page, idProducto)
    const ajeno = nombreNuevo("Ajeno")

    const cambio = await request.put(
      `/api/admin/catalogo/productos/${idProducto}`,
      {
        headers,
        data: {
          idCategoria: 1,
          nombre: ajeno,
          activo: true,
          versionEdicion: 1,
        },
      }
    )
    expect(cambio.ok()).toBe(true)
    await page.getByLabel("Nombre").fill("Mi cambio")
    await page.getByRole("button", { name: "Guardar", exact: true }).click()

    await expect(page.getByRole("alert")).toContainText(
      "Otra persona cambió este dato"
    )
    await page.getByRole("button", { name: "Cargar lo más reciente" }).click()
    await expect(page.getByLabel("Nombre")).toHaveValue(ajeno)

    const propio = nombreNuevo("Propio")
    await page.getByLabel("Nombre").fill(propio)
    await page.getByRole("button", { name: "Guardar", exact: true }).click()
    await expect(page.getByText("Producto guardado")).toBeVisible()
  })

  test("RF-02: agrega una variante con atributos", async ({
    page,
    request,
  }) => {
    const { idProducto } = await crearProducto(request)
    await abrir(page, idProducto)
    const sku = skuNuevo()

    await page.getByRole("button", { name: "Agregar variante" }).click()
    const dialogo = page.getByRole("dialog")
    await dialogo.getByLabel("SKU").fill(sku)
    await dialogo.getByLabel("Precio").fill("175")
    await dialogo.getByLabel("Existencia inicial").fill("3")
    await dialogo.getByRole("button", { name: "Agregar atributo" }).click()
    await dialogo.getByLabel("Atributo").fill("Talla")
    await dialogo.getByLabel("Valor").fill("L")
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo).toBeHidden()
    const linea = fila(page, sku.toUpperCase())
    await expect(linea).toContainText("Talla: L")
    await expect(linea).toContainText("Q175.00")
  })

  test("RF-02: un SKU que ya existe se marca en su campo", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)

    await page.getByRole("button", { name: "Agregar variante" }).click()
    const dialogo = page.getByRole("dialog")
    await dialogo.getByLabel("SKU").fill(sku)
    await dialogo.getByLabel("Precio").fill("175")
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(
      dialogo.getByText("Ya existe una variante con ese SKU")
    ).toBeVisible()
    await expect(dialogo.getByLabel("SKU")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  test("RF-02: una combinación de atributos repetida se avisa", async ({
    page,
    request,
  }) => {
    const { idProducto } = await crearProducto(request)
    await abrir(page, idProducto)

    await page.getByRole("button", { name: "Agregar variante" }).click()
    const dialogo = page.getByRole("dialog")
    await dialogo.getByLabel("SKU").fill(skuNuevo())
    await dialogo.getByLabel("Precio").fill("175")
    await dialogo.getByRole("button", { name: "Agregar atributo" }).click()
    await dialogo.getByLabel("Atributo").fill("Talla")
    await dialogo.getByLabel("Valor").fill("M")
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo.getByRole("alert")).toContainText(/combinaci[oó]n/i)
    await expect(dialogo).toBeVisible()
  })

  test("RF-02: guardar una variante no borra lo escrito arriba", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)
    const sinGuardar = nombreNuevo("Sin guardar")

    await page.getByLabel("Nombre del producto").fill(sinGuardar)
    await cambiarPrecio(page, sku, "111")
    await expect(fila(page, sku)).toContainText("Q111.00")

    await expect(page.getByLabel("Nombre del producto")).toHaveValue(sinGuardar)
  })

  test("RF-02: si falla el cambio de estado lo dice y no cambia nada", async ({
    page,
    request,
  }) => {
    const { idProducto, sku } = await crearProducto(request)
    await abrir(page, idProducto)
    await page.route("**/api/admin/catalogo/variantes/*", (ruta) =>
      ruta.fulfill({ status: 503, json: {} })
    )

    await page.getByRole("button", { name: `Desactivar ${sku}` }).click()

    await expect(page.getByText("No se pudo cambiar el estado")).toBeVisible()
    await expect(fila(page, sku)).not.toContainText("Inactiva")
  })

  for (const ancho of [390, 820, 1024]) {
    test(`a ${ancho} px la tabla de variantes se lee completa`, async ({
      page,
      request,
    }) => {
      const { idProducto, sku } = await crearProducto(request)
      await page.setViewportSize({ width: ancho, height: 844 })
      await abrir(page, idProducto)
      await expect(fila(page, sku)).toBeVisible()

      const recortada = await page
        .getByRole("table")
        .evaluate(
          (tabla) =>
            tabla.parentElement!.scrollWidth - tabla.parentElement!.clientWidth
        )

      expect(recortada).toBeLessThanOrEqual(0)
      await expect(
        page.getByRole("button", { name: `Desactivar ${sku}` })
      ).toBeVisible()
    })
  }
})

test.describe("el panel se mantiene al día", etiqueta, () => {
  const encabezados = async (request: APIRequestContext) => ({
    Authorization: `Bearer ${await tokenAdmin(request)}`,
  })

  interface CategoriaApi {
    idCategoria: number
    nombre: string
    descripcion: string | null
    activa: boolean
  }

  async function crearCategoria(request: APIRequestContext) {
    const nombre = nombreNuevo("Al dia")
    const headers = await encabezados(request)
    const respuesta = await request.post("/api/admin/catalogo/categorias", {
      headers,
      data: { nombre, descripcion: "Original" },
    })
    expect(respuesta.ok()).toBe(true)
    const { categoria } = (await respuesta.json()) as {
      categoria: CategoriaApi
    }
    return { categoria, headers }
  }

  async function crearProducto(
    request: APIRequestContext,
    idCategoria = 1,
    existenciaInicial?: number
  ) {
    const nombre = nombreNuevo("Al dia")
    const respuesta = await request.post("/api/admin/catalogo/productos", {
      headers: await encabezados(request),
      data: {
        idCategoria,
        nombre,
        variantes: [
          {
            sku: `E2E-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
            precio: 100,
            ...(existenciaInicial !== undefined && { existenciaInicial }),
          },
        ],
      },
    })
    expect(respuesta.ok()).toBe(true)
    const { producto } = (await respuesta.json()) as {
      producto: { idProducto: number }
    }
    return { ...producto, nombre }
  }

  async function categoriaActual(
    request: APIRequestContext,
    idCategoria: number,
    headers: Record<string, string>
  ) {
    const respuesta = await request.get("/api/admin/catalogo/categorias", {
      headers,
    })
    const { items } = (await respuesta.json()) as { items: CategoriaApi[] }
    return items.find((c) => c.idCategoria === idCategoria)!
  }

  async function buscarProducto(page: Page, nombre: string) {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto("/panel/productos")
    await page.getByLabel("Buscar productos").fill(nombre)
    await page.getByLabel("Buscar productos").press("Enter")
    await expect(fila(page, nombre)).toBeVisible()
  }

  const irACategorias = async (page: Page) => {
    await page.getByRole("link", { name: "Categorías" }).click()
    await expect(
      page.getByRole("heading", { name: "Categorías", level: 1 })
    ).toBeVisible()
  }

  const eliminar = async (page: Page, nombre: string) => {
    await page.getByRole("button", { name: `Eliminar ${nombre}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()
  }

  /** Lo que queda en el diálogo justo después de cerrarlo, durante la animación de salida. */
  const contenidoAlCerrar = (page: Page) =>
    page.evaluate(async () => {
      const dialogo = document.querySelector('[role="dialog"]')!
      const cancelar = [...dialogo.querySelectorAll("button")].find(
        (b) => b.textContent === "Cancelar"
      )!
      cancelar.click()
      await new Promise(requestAnimationFrame)
      return {
        texto: dialogo.textContent,
        valor: dialogo.querySelector("input")?.value,
      }
    })

  test("RF-02: reabrir un producto dado de baja no lo muestra activo", async ({
    page,
    request,
  }) => {
    const { idProducto, nombre } = await crearProducto(request, 1, 5)
    await buscarProducto(page, nombre)
    await page.getByRole("link", { name: `Editar ${nombre}` }).click()
    await expect(page).toHaveURL(new RegExp(`/panel/productos/${idProducto}$`))
    await expect(page.getByRole("checkbox", { name: "Activo" })).toBeChecked()

    await page.goBack()
    await eliminar(page, nombre)
    await expect(page.getByText("Producto desactivado")).toBeVisible()
    await page.getByRole("link", { name: `Editar ${nombre}` }).click()

    await expect(
      page.getByRole("checkbox", { name: "Activo" })
    ).not.toBeChecked()
  })

  test("RF-02: dado de baja sin ventas no dice que tuvo ventas", async ({
    page,
    request,
  }) => {
    const { nombre } = await crearProducto(request, 1, 5)
    await buscarProducto(page, nombre)

    await eliminar(page, nombre)

    await expect(page.getByText("Producto desactivado")).toBeVisible()
    await expect(page.getByText(/^Tiene historial:/)).toBeVisible()
    await expect(page.getByText("Tiene ventas")).toHaveCount(0)
  })

  test("RF-02: editar desde una pestaña vieja se rechaza sin pisar el cambio ajeno", async ({
    page,
    request,
  }) => {
    const { categoria, headers } = await crearCategoria(request)
    await abrirCategorias(page)
    await expect(fila(page, categoria.nombre)).toContainText("Activa")

    const cambio = await request.put(
      `/api/admin/catalogo/categorias/${categoria.idCategoria}`,
      {
        headers,
        data: {
          nombre: categoria.nombre,
          descripcion: "Original",
          activa: false,
          versionEdicion: 1,
        },
      }
    )
    expect(cambio.ok()).toBe(true)
    await page
      .getByRole("button", { name: `Editar ${categoria.nombre}` })
      .click()
    await page.getByLabel("Descripción").fill("Corregida")
    await page.getByRole("button", { name: "Guardar" }).click()

    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
      "Otra persona cambió este dato"
    )
    expect(
      await categoriaActual(request, categoria.idCategoria, headers)
    ).toMatchObject({ descripcion: "Original", activa: false })

    await page.getByRole("button", { name: "Cargar lo más reciente" }).click()
    await expect(page.getByLabel("Descripción")).toHaveValue("Original")
    await page.getByLabel("Descripción").fill("Corregida")
    await page.getByRole("button", { name: "Guardar" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    expect(
      await categoriaActual(request, categoria.idCategoria, headers)
    ).toMatchObject({ descripcion: "Corregida", activa: false })
  })

  test("RF-02: desactivar desde una pestaña vieja no revierte un renombrado", async ({
    page,
    request,
  }) => {
    const { categoria, headers } = await crearCategoria(request)
    await abrirCategorias(page)
    await expect(fila(page, categoria.nombre)).toContainText("Activa")
    const renombrada = nombreNuevo("Renombrada")

    const cambio = await request.put(
      `/api/admin/catalogo/categorias/${categoria.idCategoria}`,
      {
        headers,
        data: {
          nombre: renombrada,
          descripcion: "Otra",
          activa: true,
          versionEdicion: 1,
        },
      }
    )
    expect(cambio.ok()).toBe(true)
    await page
      .getByRole("button", { name: `Desactivar ${categoria.nombre}` })
      .click()
    await expect(fila(page, renombrada)).toContainText("Inactiva")

    expect(
      await categoriaActual(request, categoria.idCategoria, headers)
    ).toMatchObject({
      nombre: renombrada,
      descripcion: "Otra",
      activa: false,
    })
  })

  test("RF-02: renombrar una categoría se ve enseguida en Productos", async ({
    page,
    request,
  }) => {
    const { categoria } = await crearCategoria(request)
    const { nombre } = await crearProducto(request, categoria.idCategoria)
    const renombrada = nombreNuevo("Renombrada")
    await buscarProducto(page, nombre)
    await expect(fila(page, nombre)).toContainText(categoria.nombre)

    await irACategorias(page)
    await page
      .getByRole("button", { name: `Editar ${categoria.nombre}` })
      .click()
    await page.getByLabel("Nombre").fill(renombrada)
    await page.getByRole("button", { name: "Guardar" }).click()
    await expect(fila(page, renombrada)).toBeVisible()
    await page.goBack()

    await expect(fila(page, nombre)).toContainText(renombrada)
  })

  test("RF-02: eliminar un producto actualiza el conteo de su categoría", async ({
    page,
    request,
  }) => {
    const { categoria } = await crearCategoria(request)
    const { nombre } = await crearProducto(request, categoria.idCategoria)
    await buscarProducto(page, nombre)
    await irACategorias(page)
    await expect(
      fila(page, categoria.nombre).getByTestId("con-productos")
    ).toHaveText("1")

    await page.goBack()
    await eliminar(page, nombre)
    await expect(page.getByText("Producto eliminado")).toBeVisible()
    await page.goForward()

    await expect(
      fila(page, categoria.nombre).getByTestId("con-productos")
    ).toHaveCount(0)
  })

  test("RF-02: el diálogo de categoría no cambia mientras se cierra", async ({
    page,
    request,
  }) => {
    const { categoria } = await crearCategoria(request)
    await abrirCategorias(page)
    await page
      .getByRole("button", { name: `Editar ${categoria.nombre}` })
      .click()
    await expect(page.getByRole("dialog")).toBeVisible()

    const { texto, valor } = await contenidoAlCerrar(page)

    expect(texto).toContain("Editar categoría")
    expect(valor).toBe(categoria.nombre)
  })

  test("RF-02: el diálogo de precio no cambia mientras se cierra", async ({
    page,
    request,
  }) => {
    const { idProducto } = await crearProducto(request)
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(`/panel/productos/${idProducto}`)
    await page.getByRole("button", { name: /^Cambiar precio de/ }).click()
    await expect(page.getByRole("dialog")).toBeVisible()

    const { texto, valor } = await contenidoAlCerrar(page)

    expect(texto).toContain("E2E-")
    expect(valor).toBe("100.00")
  })
})
