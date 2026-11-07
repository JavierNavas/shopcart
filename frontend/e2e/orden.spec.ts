import { expect, test, type Page } from "@playwright/test"

import { ADMIN, CLIENTE, entrar } from "./ayudas"

const etiqueta = {
  tag: [
    "@operacion",
    "@compra",
    "@inventario",
    "@administracion",
    "@dashboard",
  ],
}

const PEDIDO = {
  idPedido: 1,
  numeroPedido: "PED-1",
  estado: "Pagado",
  total: 100,
  cantidadArticulos: 1,
  creadoEn: "2026-11-01T12:00:00.000Z",
  cliente: { idUsuario: 1, nombre: "Ana", correo: "ana@prueba.gt" },
}

const LISTADOS: {
  nombre: string
  cuenta: typeof ADMIN
  ruta: string
  api: RegExp
  /** Una columna que ya es el orden inicial en ascendente invierte al primer clic. */
  columnas: [titulo: string, sort: string, inicial?: "asc"][]
  simular?: object
}[] = [
  {
    nombre: "pedidos del panel",
    cuenta: ADMIN,
    ruta: "/panel/pedidos",
    api: /\/api\/pedidos\?/,
    columnas: [
      ["Pedido", "numeroPedido"],
      ["Fecha", "creadoEn"],
      ["Total", "total"],
    ],
  },
  {
    nombre: "mis pedidos",
    cuenta: CLIENTE,
    ruta: "/mis-pedidos",
    api: /\/api\/pedidos\?/,
    columnas: [
      ["Pedido", "numeroPedido"],
      ["Total", "total"],
    ],
    simular: { items: [PEDIDO], page: 1, pageSize: 10, total: 1 },
  },
  {
    nombre: "cupones",
    cuenta: ADMIN,
    ruta: "/panel/cupones",
    api: /\/api\/admin\/cupones\?/,
    columnas: [
      ["Código", "codigo"],
      ["Vigencia", "vigenteHasta"],
      ["Usos", "usosActuales"],
    ],
  },
  {
    nombre: "existencias",
    cuenta: ADMIN,
    ruta: "/panel/inventario",
    api: /\/api\/inventario\/existencias\?/,
    columnas: [
      ["Variante", "producto"],
      ["Disponible", "existenciaDisponible", "asc"],
    ],
  },
  {
    nombre: "bitácora",
    cuenta: ADMIN,
    ruta: "/panel/bitacora",
    api: /\/api\/admin\/bitacora\?/,
    columnas: [
      ["Cambio", "modulo"],
      ["Acción", "accion"],
      ["Fecha", "fecha"],
    ],
  },
  {
    nombre: "carritos abandonados",
    cuenta: ADMIN,
    ruta: "/panel",
    api: /\/api\/admin\/reportes\/carritos-abandonados\?/,
    columnas: [
      ["Última actividad", "ultimaActividadEn"],
      ["Artículos", "cantidadArticulos"],
      ["Subtotal", "subtotal"],
    ],
  },
]

async function abrir(page: Page, cuenta: typeof ADMIN, ruta: string) {
  await entrar(page, cuenta)
  await expect(page).not.toHaveURL(/\/entrar/)
  await page.goto(ruta)
}

for (const { nombre, cuenta, ruta, api, columnas, simular } of LISTADOS) {
  test.describe(`S3: orden de ${nombre}`, etiqueta, () => {
    for (const [titulo, sort, inicial] of columnas) {
      test(`ordena por ${titulo} en el servidor`, async ({ page }) => {
        const consultas: string[] = []
        await page.route(api, async (peticion) => {
          consultas.push(peticion.request().url())
          if (simular) await peticion.fulfill({ json: simular })
          else await peticion.continue()
        })
        await abrir(page, cuenta, ruta)
        const encabezado = page.getByRole("columnheader", { name: titulo })
        const boton = page.getByRole("button", {
          name: `Ordenar por ${titulo}`,
        })

        const [primera, segunda] =
          inicial === "asc"
            ? (["desc", "asc"] as const)
            : (["asc", "desc"] as const)
        const ARIA = { asc: "ascending", desc: "descending" }

        await boton.click()
        await expect(page).toHaveURL(
          new RegExp(`sort=${sort}&order=${primera}`)
        )
        await expect(encabezado).toHaveAttribute("aria-sort", ARIA[primera])
        await expect
          .poll(() =>
            consultas.some(
              (u) =>
                u.includes(`sort=${sort}`) && u.includes(`order=${primera}`)
            )
          )
          .toBe(true)

        await boton.click()
        await expect(page).toHaveURL(
          new RegExp(`sort=${sort}&order=${segunda}`)
        )
        await expect(encabezado).toHaveAttribute("aria-sort", ARIA[segunda])

        await page.reload()
        await expect(encabezado).toHaveAttribute("aria-sort", ARIA[segunda])
      })
    }

    test("sin orden en la URL marca el orden natural o ninguno", async ({
      page,
    }) => {
      await page.route(api, (peticion) =>
        simular ? peticion.fulfill({ json: simular }) : peticion.continue()
      )
      await abrir(page, cuenta, `${ruta}?sort=clave&order=lado`)

      await expect(
        page.getByRole("button", { name: `Ordenar por ${columnas[0][0]}` })
      ).toBeVisible()
      await expect(page.getByText("No se pudo cargar")).toHaveCount(0)
    })
  })
}

test(
  "cambiar el orden vuelve a la primera página",
  etiqueta,
  async ({ page }) => {
    await abrir(page, ADMIN, "/panel/pedidos?page=2")

    await page.getByRole("button", { name: "Ordenar por Total" }).click()

    await expect(page).toHaveURL(/sort=total/)
    await expect(page).not.toHaveURL(/page=2/)
  }
)

test("cambiar un filtro conserva el orden", etiqueta, async ({ page }) => {
  await abrir(page, ADMIN, "/panel/pedidos?sort=total&order=desc")

  await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
  await page.getByRole("option", { name: "Entregado" }).click()

  await expect(page).toHaveURL(/estado=/)
  await expect(page).toHaveURL(/sort=total&order=desc/)
})

test(
  "en mis pedidos cambiar el estado conserva el orden",
  etiqueta,
  async ({ page }) => {
    await page.route(/\/api\/pedidos\?/, (peticion) =>
      peticion.fulfill({
        json: { items: [PEDIDO], page: 1, pageSize: 10, total: 1 },
      })
    )
    await abrir(page, CLIENTE, "/mis-pedidos?sort=total&order=desc")

    await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
    await page.getByRole("option", { name: "Entregado" }).click()

    await expect(page).toHaveURL(/estado=/)
    await expect(page).toHaveURL(/sort=total&order=desc/)
  }
)

test(
  "ordenar no cuenta como filtro en la bitácora",
  etiqueta,
  async ({ page }) => {
    await abrir(page, ADMIN, "/panel/bitacora")

    await page.getByRole("button", { name: "Ordenar por Acción" }).click()

    await expect(page).toHaveURL(/sort=accion/)
    await expect(
      page.getByRole("button", { name: "Limpiar filtros" })
    ).toHaveCount(0)
  }
)

for (const [nombre, ruta] of [
  ["pedidos", "/panel/pedidos?estado=Pagado&sort=total&order=desc"],
  ["bitácora", "/panel/bitacora?accion=MODIFICAR&sort=accion&order=desc"],
]) {
  test(
    `limpiar los filtros de ${nombre} conserva el orden`,
    etiqueta,
    async ({ page }) => {
      await abrir(page, ADMIN, ruta)

      await page.getByRole("button", { name: "Limpiar filtros" }).click()

      await expect(page).not.toHaveURL(/estado=|accion=MODIFICAR/)
      await expect(page).toHaveURL(/sort=\w+&order=desc/)
    }
  )
}

test(
  "ordenar los carritos no quita la tabla mientras carga",
  etiqueta,
  async ({ page }) => {
    await page.route(
      /carritos-abandonados\?.*sort=subtotal/,
      async (peticion) => {
        await new Promise((listo) => setTimeout(listo, 2_000))
        await peticion.continue()
      }
    )
    await abrir(page, ADMIN, "/panel")
    const boton = page.getByRole("button", { name: "Ordenar por Subtotal" })

    await boton.click()

    await expect(page).toHaveURL(/sort=subtotal/)
    await expect(boton).toBeFocused({ timeout: 1_000 })
  }
)

test.describe("orden con columnas ocultas", etiqueta, () => {
  const selector = (page: Page) =>
    page.getByRole("combobox", { name: "Ordenar por" })

  test("en el teléfono se ordena por una columna oculta", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.route(/\/api\/pedidos\?/, (peticion) =>
      peticion.fulfill({
        json: { items: [PEDIDO], page: 1, pageSize: 10, total: 1 },
      })
    )
    await abrir(page, CLIENTE, "/mis-pedidos")

    await selector(page).click()
    await page.getByRole("option", { name: "Fecha (ascendente)" }).click()

    await expect(page).toHaveURL(/sort=creadoEn&order=asc/)
    await expect(selector(page)).toContainText("Fecha (ascendente)")
  })

  test("en una laptop la bitácora ofrece ordenar por fecha", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1100, height: 800 })
    await abrir(page, ADMIN, "/panel/bitacora")

    await expect(selector(page)).toContainText("Fecha (descendente)")
  })

  test("con todas las columnas a la vista no hace falta", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await abrir(page, ADMIN, "/panel/bitacora")

    await expect(
      page.getByRole("button", { name: "Ordenar por Fecha" })
    ).toBeVisible()
    await expect(selector(page)).toBeHidden()
  })
})
