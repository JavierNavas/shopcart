import { expect, test, type Page } from "@playwright/test"

import {
  ADMIN,
  agregarDesdeDetalle,
  CLIENTE,
  crearCliente,
  enlaceCarrito,
  entrar,
  lineas,
  OPERADOR,
  productoConExistencia,
} from "../e2e/ayudas"

// Seis meses por mes: muestra todas las categorías de las semillas.
const hoy = new Date()
const haceSeisMeses = new Date(hoy.getFullYear(), hoy.getMonth() - 5, 1)
const dia = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`
const PANEL = `/panel?desde=${dia(haceSeisMeses)}&hasta=${dia(hoy)}&agrupacion=MES`

// Capturas del README sobre la base E2E con semillas: `scripts/capturas.sh`.
const DESTINO = "../docs/capturas"

const ANCHOS = { escritorio: 1440, movil: 390 } as const

async function capturar(page: Page, nombre: string) {
  await page.waitForLoadState("networkidle")
  // Los avisos emergentes tapan contenido: se espera a que se cierren.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, {
    timeout: 15_000,
  })
  // Gráficas y diálogos terminan su animación de entrada.
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${DESTINO}/${nombre}.png` })
}

async function enAncho(page: Page, ancho: number) {
  await page.setViewportSize({ width: ancho, height: ancho > 600 ? 900 : 844 })
}

async function sesion(page: Page, cuenta: typeof CLIENTE) {
  await entrar(page, cuenta)
  await expect(page).not.toHaveURL(/\/entrar/)
}

test.describe.configure({ mode: "serial" })

test("tienda", async ({ page }) => {
  for (const [sufijo, ancho] of Object.entries(ANCHOS)) {
    await enAncho(page, ancho)
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await capturar(page, `tienda-portada-${sufijo}`)

    await page.goto("/productos")
    await expect(page.getByText(/\d+ productos/)).toBeVisible()
    await capturar(page, `tienda-catalogo-${sufijo}`)
  }

  await enAncho(page, ANCHOS.escritorio)
  const { producto } = await productoConExistencia(page)
  await page.goto(`/productos/${producto.idProducto}`)
  await expect(
    page.getByRole("button", { name: "Agregar al carrito" })
  ).toBeVisible()
  await capturar(page, "tienda-detalle-escritorio")
})

test("compra", async ({ page }) => {
  await enAncho(page, ANCHOS.escritorio)
  const cuenta = await crearCliente(page)
  await sesion(page, cuenta)

  await page.goto("/direcciones")
  await page.getByRole("button", { name: "Agregar dirección" }).click()
  await page.getByLabel("Nombre de quien recibe").fill("Ana Pérez")
  await page.getByLabel("Teléfono").fill("55551234")
  await page.getByLabel("Calle y número").fill("6a avenida 1-23, zona 1")
  await page.getByLabel("Municipio").fill("Guatemala")
  await page.getByLabel("Departamento").fill("Guatemala")
  await page.getByRole("button", { name: "Guardar dirección" }).click()

  const primero = await productoConExistencia(page)
  const segundo = await productoConExistencia(page, () => true, {
    desdeElFinal: true,
  })
  await agregarDesdeDetalle(page, primero.producto)
  // La ayuda espera «1 artículo»: el segundo se agrega a mano.
  await page.goto(`/productos/${segundo.producto.idProducto}`)
  await page.getByRole("button", { name: "Agregar al carrito" }).click()
  await expect(enlaceCarrito(page)).toHaveAccessibleName(/2 artículos/)
  await enlaceCarrito(page).click()
  await expect(lineas(page)).toHaveCount(2)
  await capturar(page, "compra-carrito-escritorio")

  await enAncho(page, ANCHOS.movil)
  // Recargar descarta el aviso «Agregado al carrito», que reaparece al cambiar el ancho.
  await page.reload()
  await expect(lineas(page)).toHaveCount(2)
  await capturar(page, "compra-carrito-movil")
  await enAncho(page, ANCHOS.escritorio)

  await page.goto("/checkout")
  await page.getByRole("button", { name: "Reservar y pagar" }).click()
  await expect(page).toHaveURL(/\/checkout\/\d+$/)
  await expect(page.getByRole("button", { name: /^Pagar/ })).toBeVisible()
  await page.getByLabel("Últimos 4 dígitos de la tarjeta").fill("4242")
  await capturar(page, "compra-pago-escritorio")
})

test("mis pedidos", async ({ page }) => {
  await enAncho(page, ANCHOS.escritorio)
  await sesion(page, CLIENTE)
  await page.goto("/mis-pedidos")
  await expect(page.getByRole("table")).toBeVisible()
  await capturar(page, "cliente-mis-pedidos-escritorio")
})

test("panel del administrador", async ({ page }) => {
  await enAncho(page, ANCHOS.escritorio)
  await sesion(page, ADMIN)

  await page.goto(PANEL)
  await expect(page.getByText("Ventas netas por periodo")).toBeVisible()
  await expect(page.locator(".recharts-surface").first()).toBeVisible()
  await capturar(page, "admin-dashboard-escritorio")

  for (const [ruta, nombre] of [
    ["/panel/productos", "admin-productos"],
    ["/panel/cupones", "admin-cupones"],
    ["/panel/bitacora", "admin-bitacora"],
  ] as const) {
    await page.goto(ruta)
    await expect(page.getByRole("table")).toBeVisible()
    await capturar(page, `${nombre}-escritorio`)
  }

  await enAncho(page, ANCHOS.movil)
  await page.goto(PANEL)
  await expect(page.getByText("Ventas netas por periodo")).toBeVisible()
  await expect(page.locator(".recharts-surface").first()).toBeVisible()
  await capturar(page, "admin-dashboard-movil")
})

test("panel del operador", async ({ page }) => {
  await enAncho(page, ANCHOS.escritorio)
  await sesion(page, OPERADOR)

  await page.goto("/panel/pedidos")
  await expect(page.getByRole("table")).toBeVisible()
  await capturar(page, "operador-pedidos-escritorio")

  await page.getByRole("table").getByRole("link").first().click()
  await expect(page).toHaveURL(/\/panel\/pedidos\/\d+$/)
  await expect(page.getByRole("heading", { name: /^Pedido / })).toBeVisible()
  await capturar(page, "operador-pedido-detalle-escritorio")

  await page.goto("/panel/inventario?sort=producto&order=asc")
  await expect(page.getByRole("table")).toBeVisible()
  await capturar(page, "operador-inventario-escritorio")
})
