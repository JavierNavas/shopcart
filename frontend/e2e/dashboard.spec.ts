import { readFile } from "node:fs/promises"

import {
  expect,
  test,
  type Download,
  type Page,
  type Response,
  type Route,
} from "@playwright/test"
import { strFromU8, unzipSync } from "fflate"

import { ADMIN, CLIENTE, entrar, OPERADOR } from "./ayudas"

const etiqueta = { tag: "@dashboard" }
const ruta = "/panel"
const API = "**/api/admin/reportes/"

const RESUMEN = {
  desde: "2026-10-09",
  hasta: "2026-11-07",
  pedidos: 12,
  ventasBrutas: 2500,
  devoluciones: 250.5,
  ventasNetas: 2249.5,
  ticketPromedio: 187.46,
  unidadesVendidas: 30,
  pedidosCancelados: 2,
  carritosAbandonados: 4,
}
const fila = (periodo: string, ventasNetas: number) => ({
  periodo,
  pedidos: 3,
  ventasBrutas: ventasNetas,
  devoluciones: 0,
  ventasNetas,
  ticketPromedio: ventasNetas / 3,
})
const VENTAS = {
  agrupacion: "DIA",
  items: [fila("2026-11-05", 1000), fila("2026-11-06", 500.25)],
}
const CATEGORIAS = {
  items: [
    {
      idCategoria: 1,
      categoria: "Calzado",
      pedidos: 8,
      unidades: 20,
      ventas: 1800,
      porcentaje: 80,
    },
    {
      idCategoria: 2,
      categoria: "Ropa",
      pedidos: 4,
      unidades: 10,
      ventas: 449.5,
      porcentaje: 20,
    },
  ],
}
const TOP = {
  items: [
    {
      idProducto: 7,
      producto: "Bota Rhino",
      categoria: "Calzado",
      pedidos: 5,
      unidades: 9,
      ventas: 900,
    },
  ],
}
const carrito = (idCarrito: number, cliente: object | null) => ({
  idCarrito,
  cliente,
  ultimaActividadEn: "2026-11-01T12:00:00.000Z",
  horasSinActividad: 48,
  cantidadArticulos: 3,
  subtotal: 123.45,
})
const CARRITOS = {
  items: [
    carrito(1, null),
    carrito(2, { idUsuario: 5, nombre: "Ana Díaz", correo: "ana@prueba.gt" }),
  ],
  page: 1,
  pageSize: 10,
  total: 2,
}

const respuestas: Record<string, object> = {
  resumen: RESUMEN,
  ventas: VENTAS,
  "ventas-por-categoria": CATEGORIAS,
  "top-productos": TOP,
  "carritos-abandonados": CARRITOS,
}

/** Datos fijos: las ventas de la base dependen de lo que hayan comprado las otras pruebas. */
async function simular(page: Page, cambios: Record<string, object> = {}) {
  const consultas: string[] = []
  await page.route(`${API}*`, async (peticion: Route) => {
    const url = new URL(peticion.request().url())
    consultas.push(url.pathname + url.search)
    const reporte = url.pathname.split("/").pop() ?? ""
    await peticion.fulfill({ json: cambios[reporte] ?? respuestas[reporte] })
  })
  return consultas
}

async function abrir(page: Page, destino = ruta) {
  await entrar(page, ADMIN)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(destino)
  await expect(
    page.getByRole("heading", { name: "Panel", level: 1 })
  ).toBeVisible()
}

const tarjeta = (page: Page, titulo: string) =>
  page.getByRole("group", { name: titulo, exact: true })
const seccion = (page: Page, titulo: string) =>
  page.getByRole("region", { name: titulo, exact: true })

/** Deja colgadas las consultas del periodo que empieza en `desde` hasta llamar a `soltar`. */
async function retener(page: Page, desde: string) {
  let soltar = () => {}
  const espera = new Promise<void>((resolver) => {
    soltar = resolver
  })
  await page.route(`${API}*`, async (peticion) => {
    if (peticion.request().url().includes(`desde=${desde}`)) await espera
    await peticion.fallback()
  })
  return soltar
}

test.describe("dashboard", etiqueta, () => {
  test("RF-08: los indicadores son los del API real", async ({ page }) => {
    // La respuesta que recibió la pantalla: otras pruebas crean pedidos en paralelo.
    const resumenes: Response[] = []
    page.on("response", (respuesta) => {
      if (/\/reportes\/resumen\?/.test(respuesta.url()))
        resumenes.push(respuesta)
    })
    await abrir(page)

    await expect(async () => {
      const respuesta = resumenes.at(-1)
      expect(respuesta?.ok()).toBe(true)
      const { pedidos } = (await respuesta?.json()) as { pedidos: number }
      await expect(tarjeta(page, "Pedidos")).toContainText(String(pedidos), {
        timeout: 500,
      })
    }).toPass()
    await expect(
      seccion(page, "Ventas netas por periodo").getByText("No se pudo cargar")
    ).toHaveCount(0)
  })

  test("RF-08: muestra el resumen con los ocho indicadores", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)

    await expect(tarjeta(page, "Ventas netas")).toContainText("Q2,249.50")
    await expect(tarjeta(page, "Pedidos")).toContainText("12")
    await expect(tarjeta(page, "Ticket promedio")).toContainText("Q187.46")
    await expect(tarjeta(page, "Unidades vendidas")).toContainText("30")
    await expect(tarjeta(page, "Ventas brutas")).toContainText("Q2,500.00")
    await expect(tarjeta(page, "Devoluciones")).toContainText("Q250.50")
    await expect(tarjeta(page, "Pedidos cancelados")).toContainText("2")
    await expect(tarjeta(page, "Carritos abandonados")).toContainText("4")
  })

  test("S4: grafica las ventas y las muestra también como tabla", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)
    const ventas = seccion(page, "Ventas netas por periodo")

    await expect(ventas.locator(".recharts-area-curve")).toBeVisible()

    await ventas.getByRole("button", { name: "Ver como tabla" }).click()
    const renglon = ventas.getByRole("row").filter({ hasText: "5 nov" })
    await expect(renglon).toContainText("Q1,000.00")
    await expect(renglon.getByRole("cell").nth(1)).toHaveText("3")
    await expect(ventas.locator(".recharts-area-curve")).toHaveCount(0)

    await ventas.getByRole("button", { name: "Ver gráfica" }).click()
    await expect(ventas.locator(".recharts-area-curve")).toBeVisible()
  })

  test("S4: al pasar sobre la gráfica muestra el periodo y el monto", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)
    const ventas = seccion(page, "Ventas netas por periodo")
    const grafica = ventas.locator(".recharts-surface").first()
    await expect(grafica).toBeVisible()

    const caja = await grafica.boundingBox()
    await page.mouse.move(
      (caja?.x ?? 0) + (caja?.width ?? 0) / 2,
      (caja?.y ?? 0) + (caja?.height ?? 0) / 2
    )
    await page.mouse.move(
      (caja?.x ?? 0) + (caja?.width ?? 0) - 16,
      (caja?.y ?? 0) + (caja?.height ?? 0) / 2
    )

    await expect(ventas.getByText("Q500.25")).toBeVisible()
  })

  test("RF-08: muestra categorías, top de productos y carritos", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)

    const categorias = seccion(page, "Ventas por categoría")
    await expect(categorias).toContainText("Calzado")
    await expect(categorias).toContainText("Q1,800.00")
    await expect(categorias).toContainText("80 %")

    const top = seccion(page, "Productos más vendidos")
    await expect(top).toContainText("Bota Rhino")
    await expect(top.getByRole("row", { name: /Bota Rhino/ })).toContainText(
      "9"
    )

    await expect(top.getByRole("button", { name: /Página/ })).toHaveCount(0)

    const carritos = seccion(page, "Carritos abandonados")
    await expect(carritos).toContainText("Invitado")
    await expect(carritos).toContainText("Ana Díaz")
    await expect(carritos).toContainText("Q123.45")
  })

  test("todas las consultas piden el mismo periodo", async ({ page }) => {
    const consultas = await simular(page)
    await abrir(page, `${ruta}?desde=2026-10-01&hasta=2026-10-31`)

    await expect(tarjeta(page, "Pedidos")).toContainText("12")
    // Filtra por el inicio: al entrar, el panel ya pidió los últimos 30 días.
    const delPeriodo = () =>
      consultas.filter((c) => c.includes("desde=2026-10-01"))
    await expect
      .poll(() => new Set(delPeriodo().map((c) => c.split("?")[0])).size)
      .toBe(5)
    for (const consulta of delPeriodo()) {
      expect(consulta).toContain("hasta=2026-10-31")
    }
  })

  test("sin filtros muestra los últimos 30 días y los pide así", async ({
    page,
  }) => {
    const consultas = await simular(page)
    await abrir(page)

    const desde = await page.getByLabel("Desde").inputValue()
    const hasta = await page.getByLabel("Hasta").inputValue()
    const dias = (Date.parse(hasta) - Date.parse(desde)) / (24 * 60 * 60 * 1000)
    expect(dias).toBe(29)
    await expect.poll(() => consultas.length).toBeGreaterThanOrEqual(5)
    expect(consultas.find((c) => c.includes("carritos-abandonados"))).toContain(
      `desde=${desde}`
    )
  })

  test("S3: fechas y agrupación viven en la URL", async ({ page }) => {
    const consultas = await simular(page)
    await abrir(page)

    await page.getByLabel("Desde").fill("2026-10-01")
    await expect(page).toHaveURL(/desde=2026-10-01/)
    await page.getByRole("button", { name: "Semana" }).click()
    await expect(page).toHaveURL(/agrupacion=SEMANA/)
    await expect
      .poll(() => consultas.some((c) => /ventas\?.*agrupacion=SEMANA/.test(c)))
      .toBe(true)

    await page.reload()
    await expect(page.getByLabel("Desde")).toHaveValue("2026-10-01")
    await expect(page.getByRole("button", { name: "Semana" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })

  test("un periodo sin datos lo dice en cada sección", async ({ page }) => {
    await simular(page, {
      resumen: {
        ...RESUMEN,
        pedidos: 0,
        ventasNetas: 0,
        ventasBrutas: 0,
        devoluciones: 0,
        ticketPromedio: 0,
        unidadesVendidas: 0,
        pedidosCancelados: 0,
        carritosAbandonados: 0,
      },
      ventas: {
        agrupacion: "DIA",
        items: [{ ...fila("2026-11-05", 0), pedidos: 0 }],
      },
      "ventas-por-categoria": { items: [] },
      "top-productos": { items: [] },
      "carritos-abandonados": { ...CARRITOS, items: [], total: 0 },
    })
    await abrir(page)

    await expect(tarjeta(page, "Ventas netas")).toContainText("Q0.00")
    await expect(seccion(page, "Ventas netas por periodo")).toContainText(
      "Sin ventas en este periodo"
    )
    await expect(seccion(page, "Ventas por categoría")).toContainText(
      "Sin ventas en este periodo"
    )
    await expect(seccion(page, "Productos más vendidos")).toContainText(
      "Sin ventas en este periodo"
    )
    await expect(seccion(page, "Carritos abandonados")).toContainText(
      "No hay carritos abandonados"
    )
  })

  test("si falla una sección las demás siguen y se puede reintentar", async ({
    page,
  }) => {
    await simular(page)
    let fallar = true
    await page.route(`${API}top-productos*`, (peticion) =>
      fallar
        ? peticion.fulfill({
            status: 503,
            json: { error: { code: "ERROR_INTERNO", message: "Sin servicio" } },
          })
        : peticion.fulfill({ json: TOP })
    )
    await abrir(page)

    const top = seccion(page, "Productos más vendidos")
    await expect(top).toContainText("No se pudo cargar")
    await expect(tarjeta(page, "Pedidos")).toContainText("12")
    await expect(seccion(page, "Ventas por categoría")).toContainText("Calzado")

    fallar = false
    await top.getByRole("button", { name: "Reintentar" }).click()
    await expect(top).toContainText("Bota Rhino")
  })

  test("al cambiar de periodo no muestra los datos del anterior", async ({
    page,
  }) => {
    await simular(page, { "ventas-por-categoria": { items: [] } })
    await abrir(page)
    await expect(tarjeta(page, "Ventas netas")).toContainText("Q2,249.50")
    await expect(seccion(page, "Ventas por categoría")).toContainText(
      "Sin ventas en este periodo"
    )
    const soltar = await retener(page, "2026-10-01")

    await page.getByLabel("Desde").fill("2026-10-01")

    await expect(tarjeta(page, "Ventas netas")).not.toContainText("Q2,249.50")
    await expect(seccion(page, "Ventas por categoría")).not.toContainText(
      "Sin ventas en este periodo"
    )
    await expect(seccion(page, "Productos más vendidos")).not.toContainText(
      "Bota Rhino"
    )
    soltar()
    await expect(tarjeta(page, "Ventas netas")).toContainText("Q2,249.50")
  })

  test("si falla una recarga conserva los datos y lo avisa", async ({
    page,
  }) => {
    await page.clock.install()
    await simular(page)
    await abrir(page)
    const top = seccion(page, "Productos más vendidos")
    await expect(top).toContainText("Bota Rhino")
    await page.route(`${API}top-productos*`, (peticion) =>
      peticion.fulfill({
        status: 422,
        json: { error: { code: "VALIDACION", message: "Sin servicio" } },
      })
    )

    await page.clock.fastForward("01:00")
    await page.getByRole("link", { name: "Pedidos" }).first().click()
    await expect(page).toHaveURL(/\/panel\/pedidos/)
    await page.getByRole("link", { name: "Panel" }).first().click()

    await expect(top).toContainText("No se pudo actualizar")
    await expect(top).toContainText("Bota Rhino")
  })

  test("un periodo de más de 10 años se avisa una vez, sin consultar", async ({
    page,
  }) => {
    const consultas = await simular(page)
    await abrir(page)
    await expect(tarjeta(page, "Pedidos")).toContainText("12")
    consultas.length = 0

    await page.getByLabel("Desde").fill("2010-01-01")

    await expect(page.getByText(/no puede pasar de 10 años/)).toHaveCount(1)
    await expect(page.getByText("No se pudo cargar")).toHaveCount(0)
    expect(consultas).toEqual([])
  })

  test("un inicio posterior al fin se avisa y los campos lo reflejan", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page, `${ruta}?desde=2026-11-01&hasta=2026-11-05`)

    await page.getByLabel("Hasta").fill("2026-10-15")

    await expect(page.getByText(/posterior/)).toBeVisible()
    await expect(page.getByLabel("Hasta")).toHaveValue("2026-10-15")
    await expect(page.getByLabel("Desde")).toHaveValue("2026-11-01")
  })

  test("al vaciar una fecha vuelve a mostrar la del periodo", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)
    const hasta = page.getByLabel("Hasta")
    const valor = await hasta.inputValue()

    await hasta.fill("")
    await hasta.blur()

    await expect(hasta).toHaveValue(valor)
  })

  test("si no carga la gráfica, el panel sigue y ofrece la tabla", async ({
    page,
  }) => {
    await simular(page)
    await page.route("**/assets/GraficaVentas-*", (peticion) =>
      peticion.abort()
    )
    await abrir(page)
    const ventas = seccion(page, "Ventas netas por periodo")

    await expect(ventas).toContainText("No se pudo cargar la gráfica")
    await expect(
      page.getByRole("link", { name: "Pedidos" }).first()
    ).toBeVisible()
    await expect(tarjeta(page, "Pedidos")).toContainText("12")

    await ventas.getByRole("button", { name: "Ver como tabla" }).click()
    await expect(
      ventas.getByRole("row").filter({ hasText: "5 nov" })
    ).toContainText("Q1,000.00")
  })

  test("cambiar la agrupación no mueve la página de carritos", async ({
    page,
  }) => {
    await simular(page, {
      "carritos-abandonados": { ...CARRITOS, total: 25 },
    })
    await abrir(page, `${ruta}?page=2`)

    await page.getByRole("button", { name: "Semana" }).click()

    await expect(page).toHaveURL(/agrupacion=SEMANA/)
    await expect(page).toHaveURL(/page=2/)
  })

  test("la vista por semana aclara qué semana es", async ({ page }) => {
    await simular(page, {
      ventas: { agrupacion: "SEMANA", items: [fila("2026-11-02", 1000)] },
    })
    await abrir(page, `${ruta}?agrupacion=SEMANA`)
    const ventas = seccion(page, "Ventas netas por periodo")

    await ventas.getByRole("button", { name: "Ver como tabla" }).click()

    await expect(ventas.getByRole("row").nth(1)).toContainText(
      "Semana del 2 nov"
    )
  })

  test("RF-08: los carritos se filtran por horas sin actividad", async ({
    page,
  }) => {
    const consultas = await simular(page, {
      "carritos-abandonados": { ...CARRITOS, total: 25 },
    })
    await abrir(page, `${ruta}?page=2`)
    const carritos = seccion(page, "Carritos abandonados")
    await expect(carritos).toContainText("48 h")

    await carritos
      .getByRole("combobox", { name: "Horas sin actividad" })
      .click()
    await page.getByRole("option", { name: "Más de 72 h" }).click()

    await expect(page).toHaveURL(/horas=72/)
    await expect(page).not.toHaveURL(/page=2/)
    await expect
      .poll(() => consultas.some((c) => /carritos.*horas=72/.test(c)))
      .toBe(true)
  })

  test("los carritos se paginan en el servidor", async ({ page }) => {
    const consultas = await simular(page, {
      "carritos-abandonados": { ...CARRITOS, total: 25 },
    })
    await abrir(page)

    const carritos = seccion(page, "Carritos abandonados")
    await carritos.getByRole("button", { name: "Página siguiente" }).click()

    await expect(page).toHaveURL(/page=2/)
    await expect
      .poll(() => consultas.some((c) => /carritos.*page=2/.test(c)))
      .toBe(true)
  })

  test("el operador entra a sus pedidos, no al dashboard", async ({ page }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    await expect(page).toHaveURL(/\/panel\/pedidos/)
  })

  test("el cliente no entra", async ({ page }) => {
    await entrar(page, CLIENTE)
    await expect(page).not.toHaveURL(/\/entrar/)
    await page.goto(ruta)
    await expect(
      page.getByRole("heading", { name: "Panel", level: 1 })
    ).toHaveCount(0)
  })

  for (const ancho of [390, 820, 1440]) {
    test(`a ${ancho} px no desborda`, async ({ page }) => {
      await simular(page)
      await page.setViewportSize({ width: ancho, height: 900 })
      await abrir(page)
      await expect(tarjeta(page, "Pedidos")).toContainText("12")
      await expect(
        seccion(page, "Ventas netas por periodo").locator(
          ".recharts-area-curve"
        )
      ).toBeVisible()

      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(sobra).toBeLessThanOrEqual(0)
    })
  }
})

test.describe("exportar a Excel", etiqueta, () => {
  const exportar = (page: Page) =>
    page.getByRole("button", { name: "Exportar a Excel" })

  /** El .xlsx es un zip: se abre y se devuelve el texto de cada archivo interno. */
  async function leerLibro(descarga: Download) {
    const archivos = unzipSync(
      new Uint8Array(await readFile(await descarga.path()))
    )
    return (nombre: string) => strFromU8(archivos[nombre])
  }

  test("S1: descarga el periodo elegido con una hoja por sección", async ({
    page,
  }) => {
    await simular(page)
    await abrir(
      page,
      `${ruta}?desde=2026-10-01&hasta=2026-10-31&agrupacion=SEMANA`
    )

    const [descarga] = await Promise.all([
      page.waitForEvent("download"),
      exportar(page).click(),
    ])

    expect(descarga.suggestedFilename()).toBe(
      "reporte-ventas-2026-10-01-a-2026-10-31.xlsx"
    )
    const libro = await leerLibro(descarga)
    for (const hoja of [
      "Resumen",
      "Ventas por periodo",
      "Por categoría",
      "Top productos",
    ]) {
      expect(libro("xl/workbook.xml")).toContain(`name="${hoja}"`)
    }
    // Los textos de las celdas viajan en sharedStrings; los montos, como números.
    expect(libro("xl/sharedStrings.xml")).toContain("Bota Rhino")
    expect(libro("xl/sharedStrings.xml")).toContain("Semana")
    expect(libro("xl/worksheets/sheet1.xml")).toContain("<v>2249.5</v>")
  })

  test("S5: si falla una consulta lo avisa y deja volver a intentar", async ({
    page,
  }) => {
    await simular(page)
    await abrir(page)
    await expect(tarjeta(page, "Pedidos")).toContainText("12")
    await page.route(`${API}top-productos*`, (peticion) =>
      peticion.fulfill({ status: 503, json: { error: { message: "Caído" } } })
    )
    // Lo ya cargado está en caché: forzar que la exportación vuelva a pedir.
    await page.goto(`${ruta}?desde=2026-09-01&hasta=2026-09-30`)
    await expect(
      page.getByRole("heading", { name: "Panel", level: 1 })
    ).toBeVisible()

    await exportar(page).click()

    await expect(page.getByText("No se pudo exportar el reporte")).toBeVisible()
    await expect(exportar(page)).toBeEnabled()
  })
})
