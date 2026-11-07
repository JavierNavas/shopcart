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

  test("una variante inactiva se distingue en la lista", async ({
    page,
    request,
  }) => {
    const { skus, ids } = await crearVariantes(request, [5])
    const cambio = await request.put(
      `/api/admin/catalogo/variantes/${ids[0]}`,
      {
        headers: { Authorization: `Bearer ${await tokenDe(request, ADMIN)}` },
        data: { precio: 100, activa: false },
      }
    )
    expect(cambio.ok()).toBe(true)

    await abrir(page, `?q=${skus[0]}`)

    await expect(fila(page, skus[0])).toContainText("Inactiva")
  })
})
