import { expect, test, type Page } from "@playwright/test"

import { ADMIN, CLIENTE, entrar } from "./ayudas"

const etiqueta = {
  tag: [
    "@tienda",
    "@carrito",
    "@compra",
    "@operacion",
    "@inventario",
    "@administracion",
    "@dashboard",
  ],
}

const ANCHOS = [
  { width: 1440, height: 900 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
]

const VISTAS: { cuenta?: typeof ADMIN; rutas: string[] }[] = [
  {
    rutas: [
      "/",
      "/productos",
      "/productos/1",
      "/carrito",
      "/entrar",
      "/registro",
    ],
  },
  { cuenta: CLIENTE, rutas: ["/cuenta", "/direcciones", "/mis-pedidos"] },
  {
    cuenta: ADMIN,
    rutas: [
      "/panel",
      "/panel/pedidos",
      "/panel/pedidos/1",
      "/panel/productos",
      "/panel/productos/nuevo",
      "/panel/productos/1",
      "/panel/categorias",
      "/panel/inventario",
      "/panel/inventario/1",
      "/panel/cupones",
      "/panel/usuarios",
      "/panel/bitacora",
    ],
  },
]

const desbordes = (page: Page) =>
  page.evaluate(() => {
    const raiz = document.documentElement
    const tablas = [
      ...document.querySelectorAll('[data-slot="table-container"]'),
    ].filter((tabla) => tabla.scrollWidth > tabla.clientWidth)
    return {
      pagina: raiz.scrollWidth - raiz.clientWidth,
      tablas: tablas.length,
    }
  })

test.describe("S7: vistas sin desborde", etiqueta, () => {
  for (const ancho of ANCHOS) {
    for (const { cuenta, rutas } of VISTAS) {
      test(`${cuenta?.correo ?? "visitante"} a ${ancho.width} px`, async ({
        page,
      }, informe) => {
        test.setTimeout(120_000)
        await page.setViewportSize(ancho)
        if (cuenta) {
          await entrar(page, cuenta)
          await expect(page).not.toHaveURL(/\/entrar/)
        }
        const fallas: string[] = []
        for (const ruta of rutas) {
          await page.goto(ruta)
          await page.waitForLoadState("networkidle")
          const nombre = `${ancho.width}${ruta.replaceAll("/", "-")}.png`
          await page.screenshot({
            path: informe.outputPath(nombre),
            fullPage: true,
          })
          const { pagina, tablas } = await desbordes(page)
          if (pagina > 0 || tablas > 0) {
            fallas.push(`${ruta}: página +${pagina}px, tablas ${tablas}`)
          }
        }
        expect(fallas).toEqual([])
      })
    }
  }
})

const LISTADOS = [
  { ruta: "/panel/pedidos", api: /\/api\/pedidos\?/, vacio: "Sin pedidos" },
  {
    ruta: "/panel/productos",
    api: /\/api\/admin\/catalogo\/productos\?/,
    vacio: "Sin productos",
  },
  {
    ruta: "/panel/inventario",
    api: /\/api\/inventario\/existencias\?/,
    vacio: "Sin",
  },
  { ruta: "/panel/cupones", api: /\/api\/admin\/cupones\?/, vacio: "Sin" },
  { ruta: "/panel/usuarios", api: /\/api\/usuarios\?/, vacio: "Sin" },
  { ruta: "/panel/bitacora", api: /\/api\/admin\/bitacora\?/, vacio: "Sin" },
]

test.describe("S5: estados de los listados", etiqueta, () => {
  for (const { ruta, api } of LISTADOS) {
    test(`${ruta} avisa el error y permite reintentar`, async ({ page }) => {
      await page.route(api, (peticion) =>
        peticion.fulfill({ status: 500, json: { mensaje: "falla" } })
      )
      await entrar(page, ADMIN)
      await expect(page).toHaveURL(/\/panel/)
      await page.goto(ruta)

      await expect(
        page.getByRole("button", { name: /reintentar/i })
      ).toBeVisible({
        timeout: 15_000,
      })
    })

    test(`${ruta} explica cuando no hay datos`, async ({ page }, informe) => {
      await page.route(api, (peticion) =>
        peticion.fulfill({
          json: { items: [], page: 1, pageSize: 20, total: 0 },
        })
      )
      await entrar(page, ADMIN)
      await expect(page).toHaveURL(/\/panel/)
      await page.goto(ruta)
      await page.waitForLoadState("networkidle")

      await expect(page.locator('[data-slot="empty"]')).toBeVisible()
      await page.screenshot({ path: informe.outputPath("vacio.png") })
    })
  }
})

test.describe("carga del panel por partes", etiqueta, () => {
  test("quien solo compra no descarga el panel", async ({ page }) => {
    const codigo: Promise<string>[] = []
    page.on("response", (respuesta) => {
      if (respuesta.url().endsWith(".js")) codigo.push(respuesta.text())
    })

    await page.goto("/")
    await page.waitForLoadState("networkidle")

    const descargado = (await Promise.all(codigo)).join("")
    expect(descargado).toContain("Don Arturo")
    for (const texto of [
      "Nueva categoría",
      "Carritos abandonados",
      "Sin actividad",
    ]) {
      expect(descargado).not.toContain(texto)
    }
  })

  test("si una pantalla no se descarga, se avisa y se puede recargar", async ({
    page,
  }) => {
    await page.route(/\/assets\/Usuarios-.*\.js/, (peticion) =>
      peticion.abort()
    )
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)

    await page.getByRole("link", { name: "Usuarios" }).click()

    await expect(
      page.getByText("No se pudo cargar esta pantalla")
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Recargar" })).toBeVisible()
    await page.getByRole("link", { name: "Cupones" }).click()
    await expect(page.getByRole("heading", { name: "Cupones" })).toBeVisible()
  })
})

test.describe("datos de columnas ocultas", etiqueta, () => {
  test.use({ viewport: { width: 1024, height: 800 } })

  test("los carritos muestran lo que su tabla oculta", async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)

    await expect(page.getByText(/\d+ h sin actividad/).first()).toBeVisible()
    await expect(page.getByText(/\d+ artículos?\b/).first()).toBeVisible()
  })

  test("las categorías muestran su descripción", async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto("/panel/categorias")

    await expect(
      page.getByText("Tenis, zapatos y sandalias").filter({ visible: true })
    ).toBeVisible()
  })
})
