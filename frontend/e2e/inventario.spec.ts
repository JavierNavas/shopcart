import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

import { ADMIN, CLIENTE, entrar, OPERADOR } from "./ayudas"

const etiqueta = { tag: "@inventario" }

const unico = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`

async function tokenDe(request: APIRequestContext, cuenta: typeof ADMIN) {
  const sesion = await request.post("/api/auth/login", { data: cuenta })
  return ((await sesion.json()) as { accessToken: string }).accessToken
}

/** Producto propio de la prueba: sus movimientos no tocan los de la tienda. */
async function crearVariantes(
  request: APIRequestContext,
  existencias: (number | undefined)[]
) {
  const nombre = `Inventario ${unico()}`
  const skus = existencias.map(() => `INV-${unico()}`)
  const respuesta = await request.post("/api/admin/catalogo/productos", {
    headers: { Authorization: `Bearer ${await tokenDe(request, ADMIN)}` },
    data: {
      idCategoria: 1,
      nombre,
      variantes: existencias.map((existenciaInicial, i) => ({
        sku: skus[i],
        precio: 100,
        ...(existenciaInicial !== undefined && { existenciaInicial }),
        atributos: { Numero: String(i) },
      })),
    },
  })
  expect(respuesta.ok()).toBe(true)
  const { producto } = (await respuesta.json()) as {
    producto: { variantes: { idVariante: number }[] }
  }
  return { nombre, skus, ids: producto.variantes.map((v) => v.idVariante) }
}

async function abrir(page: Page, consulta = "", cuenta = ADMIN) {
  await entrar(page, cuenta)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(`/panel/inventario${consulta}`)
  await expect(
    page.getByRole("heading", { name: "Inventario", level: 1 })
  ).toBeVisible()
}

const fila = (page: Page, sku: string) =>
  page.getByRole("row").filter({ hasText: sku })

const esperarExistencias = async (
  page: Page,
  sku: string,
  fisica: number,
  reservada: number,
  disponible: number
) => {
  const celdas = fila(page, sku).getByRole("cell")
  await expect(celdas.nth(1)).toHaveText(String(fisica))
  await expect(celdas.nth(2)).toHaveText(String(reservada))
  await expect(celdas.nth(3)).toHaveText(String(disponible))
}

const abrirEntrada = (page: Page, sku: string) =>
  page.getByRole("button", { name: `Registrar entrada de ${sku}` }).click()

const abrirAjuste = (page: Page, sku: string) =>
  page.getByRole("button", { name: `Ajustar ${sku}` }).click()

const guardar = (page: Page) =>
  page.getByRole("button", { name: "Guardar" }).click()

async function llenar(page: Page, cantidad: string, motivo?: string) {
  const dialogo = page.getByRole("dialog")
  await dialogo.getByLabel("Cantidad").fill(cantidad)
  if (motivo !== undefined) await dialogo.getByLabel("Motivo").fill(motivo)
}

test.describe("existencias", etiqueta, () => {
  test("RF-03: muestra física, reservada y disponible de cada variante", async ({
    page,
    request,
  }) => {
    const { nombre, skus } = await crearVariantes(request, [5])

    await abrir(page, `?q=${skus[0]}`)

    await expect(fila(page, skus[0])).toContainText(nombre)
    await esperarExistencias(page, skus[0], 5, 0, 5)
  })

  test("RF-03: la búsqueda y el filtro de agotados viven en la URL", async ({
    page,
    request,
  }) => {
    const { nombre, skus } = await crearVariantes(request, [5, undefined])
    await abrir(page)

    await page.getByLabel("Buscar en inventario").fill(nombre)
    await page.getByLabel("Buscar en inventario").press("Enter")
    await expect(fila(page, skus[0])).toBeVisible()
    await expect(fila(page, skus[1])).toBeVisible()

    await page.getByRole("checkbox", { name: "Solo agotados" }).click()
    await expect(page).toHaveURL(/agotados=1/)
    await expect(fila(page, skus[0])).toHaveCount(0)

    await page.reload()
    await expect(fila(page, skus[1])).toBeVisible()
    await expect(fila(page, skus[0])).toHaveCount(0)
    await expect(
      page.getByRole("checkbox", { name: "Solo agotados" })
    ).toBeChecked()
  })

  test("RF-03: una búsqueda sin resultados lo dice", async ({ page }) => {
    await abrir(page, `?q=noexiste${unico()}`)

    await expect(
      page.getByText("No hay variantes con esos filtros")
    ).toBeVisible()
  })

  test("parámetros inválidos en la URL no rompen la página", async ({
    page,
  }) => {
    await abrir(page, "?page=abc&agotados=x")

    await expect(page.getByRole("row").nth(1)).toBeVisible()
    await expect(
      page.getByRole("checkbox", { name: "Solo agotados" })
    ).not.toBeChecked()
  })

  test("si el API falla, reintentar recupera la lista", async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    let fallar = true
    await page.route("**/api/inventario/existencias*", (ruta) =>
      fallar ? ruta.fulfill({ status: 503, json: {} }) : ruta.continue()
    )

    await page.goto("/panel/inventario")
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible()
    fallar = false
    await page.getByRole("button", { name: "Reintentar" }).click()

    await expect(page.getByRole("row").nth(1)).toBeVisible()
  })

  test("RF-01: un cliente no entra por la URL", async ({ page }) => {
    await entrar(page, CLIENTE)
    await page.waitForURL((url) => url.pathname !== "/entrar")

    await page.goto("/panel/inventario")

    await expect(
      page.getByRole("heading", { name: "Inventario", level: 1 })
    ).toHaveCount(0)
  })

  for (const ancho of [390, 820, 1024]) {
    test(`a ${ancho} px la tabla se lee completa`, async ({
      page,
      request,
    }) => {
      const { skus } = await crearVariantes(request, [5])
      await page.setViewportSize({ width: ancho, height: 844 })

      await abrir(page, `?q=${skus[0]}`)
      await expect(fila(page, skus[0])).toBeVisible()

      const recortada = await page
        .getByRole("table")
        .evaluate(
          (tabla) =>
            tabla.parentElement!.scrollWidth - tabla.parentElement!.clientWidth
        )
      expect(recortada).toBeLessThanOrEqual(0)
      await expect(
        page.getByRole("button", { name: `Ajustar ${skus[0]}` })
      ).toBeVisible()
    })
  }
})

test.describe("entradas y ajustes", etiqueta, () => {
  test("RF-03: una entrada suma a la existencia", async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirEntrada(page, skus[0])
    await llenar(page, "3", "Factura 1234")
    await guardar(page)

    await expect(page.getByText("Entrada registrada")).toBeVisible()
    await expect(page.getByRole("button", { name: "Cancelar" })).toBeHidden()
    await esperarExistencias(page, skus[0], 8, 0, 8)
  })

  test("RF-03: la entrada no exige motivo", async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirEntrada(page, skus[0])
    await llenar(page, "1")
    await guardar(page)

    await esperarExistencias(page, skus[0], 6, 0, 6)
  })

  test("RF-03: una entrada rechaza cero, negativos y decimales", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)
    await abrirEntrada(page, skus[0])

    await guardar(page)
    await expect(page.getByText("Escribe la cantidad")).toBeVisible()

    for (const cantidad of ["0", "-2", "1.5"]) {
      await llenar(page, cantidad)
      await guardar(page)
      await expect(
        page.getByText("Escribe un número entero mayor que cero")
      ).toBeVisible()
    }
    await page.getByRole("button", { name: "Cancelar" }).click()
    await esperarExistencias(page, skus[0], 5, 0, 5)
  })

  test("RF-03-AC2: el ajuste exige motivo", async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirAjuste(page, skus[0])
    await llenar(page, "-2")
    await guardar(page)

    await expect(page.getByText("Escribe el motivo")).toBeVisible()
    await expect(page.getByRole("dialog")).toBeVisible()
  })

  test("RF-03: un ajuste con signo menos resta", async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirAjuste(page, skus[0])
    await llenar(page, "-2", "Producto dañado")
    await guardar(page)

    await expect(page.getByText("Ajuste registrado")).toBeVisible()
    await esperarExistencias(page, skus[0], 3, 0, 3)
  })

  test("RF-03: un ajuste que dejaría negativo se marca en la cantidad", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirAjuste(page, skus[0])
    await llenar(page, "-99", "Conteo físico")
    await guardar(page)

    const dialogo = page.getByRole("dialog")
    await expect(dialogo.getByText(/en negativo/)).toBeVisible()
    await expect(dialogo.getByLabel("Cantidad")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    await page.getByRole("button", { name: "Cancelar" }).click()
    await esperarExistencias(page, skus[0], 5, 0, 5)
  })

  test("RF-01: el operador también registra movimientos", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`, OPERADOR)

    await abrirEntrada(page, skus[0])
    await llenar(page, "2")
    await guardar(page)

    await esperarExistencias(page, skus[0], 7, 0, 7)
  })

  test("RF-03: doble clic en guardar registra un solo movimiento", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)

    await abrirEntrada(page, skus[0])
    await llenar(page, "2")
    await page.getByRole("button", { name: "Guardar" }).dblclick()
    await esperarExistencias(page, skus[0], 7, 0, 7)

    const respuesta = await request.get(
      `/api/inventario/variantes/${ids[0]}/kardex`,
      { headers: { Authorization: `Bearer ${await tokenDe(request, ADMIN)}` } }
    )
    const { total } = (await respuesta.json()) as { total: number }
    expect(total).toBe(2)
  })

  test("mientras se guarda no se puede cerrar y el aviso llega", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/inventario/variantes/*/entradas", async (ruta) => {
      await espera
      await ruta.continue()
    })

    await abrirEntrada(page, skus[0])
    await llenar(page, "3")
    await guardar(page)

    await expect(page.getByRole("button", { name: "Cancelar" })).toBeDisabled()
    await page.keyboard.press("Escape")
    // Más que la animación de salida: si se cerrara, el formulario ya no estaría.
    await page.waitForTimeout(500)
    await expect(page.getByRole("button", { name: "Guardar" })).toBeVisible()
    soltar()

    await expect(page.getByText("Entrada registrada")).toBeVisible()
    await esperarExistencias(page, skus[0], 8, 0, 8)
  })

  test("si se pierde la respuesta avisa que pudo registrarse y no repite", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)
    await page.route("**/api/inventario/variantes/*/entradas", async (ruta) => {
      await ruta.fetch()
      await ruta.abort("connectionfailed")
    })

    await abrirEntrada(page, skus[0])
    await llenar(page, "3")
    await guardar(page)

    const dialogo = page.getByRole("dialog")
    await expect(dialogo).toContainText("pudo haberse registrado")
    await expect(dialogo).toContainText("Revisa el kardex")
    await page.getByRole("button", { name: "Cancelar" }).click()
    await esperarExistencias(page, skus[0], 8, 0, 8)
  })

  test("un cambio en el catálogo se ve al volver a inventario", async ({
    page,
    request,
  }) => {
    const { nombre, skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)
    await expect(fila(page, skus[0])).toContainText("Activa")
    const menu = page.getByRole("navigation", { name: "Menú del panel" })

    await menu.getByRole("link", { name: "Productos" }).click()
    await expect(
      page.getByRole("heading", { name: "Productos", level: 1 })
    ).toBeVisible()
    await page.getByRole("searchbox").fill(nombre)
    await page.getByRole("searchbox").press("Enter")
    await page.getByRole("link", { name: `Editar ${nombre}` }).click()
    await page.getByRole("button", { name: `Desactivar ${skus[0]}` }).click()
    await expect(
      page.getByRole("button", { name: `Activar ${skus[0]}` })
    ).toBeVisible()

    await menu.getByRole("link", { name: "Inventario" }).click()
    await expect(
      page.getByRole("heading", { name: "Inventario", level: 1 })
    ).toBeVisible()
    await page.getByLabel("Buscar en inventario").fill(skus[0])
    await page.getByLabel("Buscar en inventario").press("Enter")

    await expect(fila(page, skus[0])).toContainText("Inactiva")
  })

  test("el menú marca su opción también en las subpantallas", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrir(page, `?q=${skus[0]}`)
    const menu = page.getByRole("navigation", { name: "Menú del panel" })

    await page.getByRole("link", { name: `Ver kardex de ${skus[0]}` }).click()
    await expect(
      page.getByRole("heading", { name: "Kardex", level: 1 })
    ).toBeVisible()
    await expect(
      menu.getByRole("link", { name: "Inventario" })
    ).toHaveAttribute("aria-current", "page")

    await page.goto("/panel/productos/nuevo")
    await expect(menu.getByRole("link", { name: "Productos" })).toHaveAttribute(
      "aria-current",
      "page"
    )
  })

  test("una variante inactiva se distingue en la lista", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    const cambio = await request.put(
      `/api/admin/catalogo/variantes/${ids[0]}`,
      {
        headers: { Authorization: `Bearer ${await tokenDe(request, ADMIN)}` },
        data: { precio: 100, activa: false, versionEdicion: 1 },
      }
    )
    expect(cambio.ok()).toBe(true)

    await abrir(page, `?q=${skus[0]}`)

    await expect(fila(page, skus[0])).toContainText("Inactiva")
  })
})

test(
  "una variante de un producto inactivo no se ve activa",
  etiqueta,
  async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])
    await page.route(/\/api\/inventario\/existencias\?/, async (peticion) => {
      const respuesta = await peticion.fetch()
      const cuerpo = (await respuesta.json()) as { items: object[] }
      await peticion.fulfill({
        json: {
          ...cuerpo,
          items: cuerpo.items.map((v) => ({ ...v, productoActivo: false })),
        },
      })
    })

    await abrir(page, `?q=${skus[0]}`)

    await expect(fila(page, skus[0])).toContainText("Inactiva")

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      fila(page, skus[0]).getByText("Inactiva").filter({ visible: true })
    ).toBeVisible()
  }
)

test.describe("kardex", etiqueta, () => {
  const encabezados = async (request: APIRequestContext) => ({
    Authorization: `Bearer ${await tokenDe(request, ADMIN)}`,
  })

  async function registrar(
    request: APIRequestContext,
    idVariante: number,
    ruta: "entradas" | "ajustes",
    cantidad: number,
    motivo: string
  ) {
    const respuesta = await request.post(
      `/api/inventario/variantes/${idVariante}/${ruta}`,
      { headers: await encabezados(request), data: { cantidad, motivo } }
    )
    expect(respuesta.ok()).toBe(true)
  }

  async function abrirKardex(page: Page, sku: string, cuenta = ADMIN) {
    await abrir(page, `?q=${sku}`, cuenta)
    await page.getByRole("link", { name: `Ver kardex de ${sku}` }).click()
    await expect(
      page.getByRole("heading", { name: "Kardex", level: 1 })
    ).toBeVisible()
  }

  const movimientos = (page: Page) =>
    page.getByRole("row").filter({
      has: page.getByRole("cell"),
    })

  test("RF-03: cada movimiento muestra usuario, motivo, cantidad y existencia", async ({
    page,
    request,
  }) => {
    const { skus, ids, nombre } = await crearVariantes(request, [5])
    await registrar(request, ids[0], "entradas", 3, "Factura 1234")
    await registrar(request, ids[0], "ajustes", -2, "Producto dañado")

    await abrirKardex(page, skus[0])

    await expect(page.getByText(nombre)).toBeVisible()
    await expect(page.getByText(skus[0])).toBeVisible()
    await expect(movimientos(page)).toHaveCount(3)
    const reciente = movimientos(page).first()
    await expect(reciente).toContainText("Producto dañado")
    await expect(reciente).toContainText("admin@shopcart.gt")
    await expect(reciente).toContainText("-2")
    await expect(reciente.getByRole("cell").nth(2)).toHaveText("8")
    await expect(reciente.getByRole("cell").nth(3)).toHaveText("6")
    await expect(movimientos(page).nth(1)).toContainText("+3")
    await expect(movimientos(page).nth(1)).toContainText("Factura 1234")
  })

  test("RF-03: recargar conserva la variante y la página vive en la URL", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    for (let i = 0; i < 20; i++) {
      await registrar(request, ids[0], "entradas", 1, `Lote ${i}`)
    }

    await abrirKardex(page, skus[0])
    await page.getByRole("button", { name: "Página siguiente" }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(movimientos(page)).toHaveCount(1)

    await page.reload()
    await expect(movimientos(page)).toHaveCount(1)
    await expect(page.getByText(skus[0])).toBeVisible()
  })

  test("RF-03: enseña el pedido o la devolución que causó el movimiento", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    const base = {
      fecha: "2026-11-06T12:00:00Z",
      existenciaAnterior: 5,
      existenciaResultante: 4,
      motivo: null,
      idUsuario: null,
      usuario: null,
      idDevolucion: null,
    }
    await page.route(`**/api/inventario/variantes/${ids[0]}/kardex*`, (ruta) =>
      ruta.fulfill({
        json: {
          items: [
            {
              ...base,
              idKardex: 2,
              tipo: "DEVOLUCION",
              nombreTipo: "Devolución",
              cantidad: 1,
              idPedido: null,
              idDevolucion: 7,
            },
            {
              ...base,
              idKardex: 1,
              tipo: "VENTA",
              nombreTipo: "Venta",
              cantidad: -1,
              idPedido: 42,
            },
          ],
          page: 1,
          pageSize: 20,
          total: 2,
        },
      })
    )

    await abrirKardex(page, skus[0])

    await expect(movimientos(page).nth(0)).toContainText("Devolución #7")
    await expect(movimientos(page).nth(1)).toContainText("Pedido #42")
  })

  test("RF-01: el operador consulta el kardex", async ({ page, request }) => {
    const { skus } = await crearVariantes(request, [5])

    await abrirKardex(page, skus[0], OPERADOR)

    await expect(movimientos(page)).toHaveCount(1)
  })

  test("el encabezado no depende de cómo se llegó", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)

    await page.goto(`/panel/inventario/${ids[0]}`)

    await expect(page.getByText(skus[0])).toBeVisible()
    await expect(page.getByText(/Física 5/)).toBeVisible()
  })

  test("volver conserva los filtros del inventario", async ({
    page,
    request,
  }) => {
    const { skus } = await crearVariantes(request, [5])
    await abrirKardex(page, skus[0])

    await page
      .getByRole("link", { name: "Inventario", exact: true })
      .last()
      .click()

    await expect(page).toHaveURL(new RegExp(`/panel/inventario\\?q=${skus[0]}`))
  })

  test("si la variante ya no existe, volver conserva los filtros", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    await page.route(`**/api/inventario/variantes/${ids[0]}/kardex*`, (ruta) =>
      ruta.fulfill({
        status: 404,
        json: { error: { code: "NO_ENCONTRADO", message: "No existe" } },
      })
    )
    await abrir(page, `?q=${skus[0]}`)

    await page.getByRole("link", { name: `Ver kardex de ${skus[0]}` }).click()
    await page.getByRole("link", { name: "Volver a inventario" }).click()

    await expect(page).toHaveURL(new RegExp(`\\?q=${skus[0]}`))
  })

  test("RF-01: un cliente no entra por la URL", async ({ page, request }) => {
    const { ids } = await crearVariantes(request, [5])
    await entrar(page, CLIENTE)
    await page.waitForURL((url) => url.pathname !== "/entrar")

    await page.goto(`/panel/inventario/${ids[0]}`)

    await expect(
      page.getByRole("heading", { name: "Kardex", level: 1 })
    ).toHaveCount(0)
  })

  for (const id of ["999999999", "abc"]) {
    test(`una variante inválida (${id}) lo dice y deja volver`, async ({
      page,
    }) => {
      await entrar(page, ADMIN)
      await expect(page).toHaveURL(/\/panel/)

      await page.goto(`/panel/inventario/${id}`)

      await expect(page.getByText("Esta variante no existe")).toBeVisible()
      await page.getByRole("link", { name: "Volver a inventario" }).click()
      await expect(
        page.getByRole("heading", { name: "Inventario", level: 1 })
      ).toBeVisible()
    })
  }

  test("si el API falla, reintentar recupera el kardex", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    let fallar = true
    await page.route(`**/api/inventario/variantes/${ids[0]}/kardex*`, (ruta) =>
      fallar ? ruta.fulfill({ status: 503, json: {} }) : ruta.continue()
    )

    await abrir(page, `?q=${skus[0]}`)
    await page.getByRole("link", { name: `Ver kardex de ${skus[0]}` }).click()
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible()
    fallar = false
    await page.getByRole("button", { name: "Reintentar" }).click()

    await expect(movimientos(page)).toHaveCount(1)
  })

  for (const ancho of [390, 820, 1024]) {
    test(`a ${ancho} px el kardex se lee completo`, async ({
      page,
      request,
    }) => {
      const { skus, ids } = await crearVariantes(request, [5])
      await registrar(request, ids[0], "ajustes", -1, "Motivo ".repeat(30))
      await page.setViewportSize({ width: ancho, height: 844 })

      await abrirKardex(page, skus[0])
      await expect(movimientos(page)).toHaveCount(2)

      const recortada = await page
        .getByRole("table")
        .evaluate(
          (tabla) =>
            tabla.parentElement!.scrollWidth - tabla.parentElement!.clientWidth
        )
      expect(recortada).toBeLessThanOrEqual(0)
      await expect(movimientos(page).first()).toContainText("Motivo")
    })
  }
})

test.describe("verificación del kardex", etiqueta, () => {
  test("RF-03: avisa que la existencia coincide con el kardex", async ({
    page,
  }) => {
    await abrir(page)

    await expect(page.getByText(/El kardex cuadra/)).toBeVisible()
  })

  test("RF-03: nombra las variantes que no cuadran", async ({ page }) => {
    await page.route("**/api/inventario/verificacion", (ruta) =>
      ruta.fulfill({
        json: {
          cuadra: false,
          diferencias: [
            {
              idVariante: 1,
              sku: "CAM-M",
              existenciaFisica: 5,
              sumaKardex: 4,
            },
          ],
        },
      })
    )

    await abrir(page)

    const alerta = page.getByRole("alert")
    await expect(alerta).toContainText("CAM-M")
    await expect(alerta).toContainText("física 5")
    await expect(alerta).toContainText("kardex 4")
  })

  test("RF-03: si no se pudo verificar no afirma que cuadra", async ({
    page,
  }) => {
    await page.route("**/api/inventario/verificacion", (ruta) =>
      ruta.fulfill({ status: 503, json: {} })
    )

    await abrir(page)

    await expect(page.getByText("No se pudo verificar el kardex")).toBeVisible()
    await expect(page.getByText(/El kardex cuadra/)).toHaveCount(0)
  })
})
