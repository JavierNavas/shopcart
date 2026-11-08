import { expect, test } from "@playwright/test"

test(
  "la portada carga con la marca Don Arturo",
  { tag: "@humo" },
  async ({ page }) => {
    await page.goto("/")

    await expect(page).toHaveTitle("Don Arturo")
    await expect(
      page.getByRole("img", { name: "Don Arturo" }).first()
    ).toBeVisible()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  }
)

test(
  "una ruta profunda carga la aplicación, no un 404 del servidor",
  { tag: "@humo" },
  async ({ page }) => {
    const respuesta = await page.goto("/ruta/que/no/existe")

    expect(respuesta?.status()).toBe(200)
    await expect(
      page.getByRole("heading", { name: "Esta página no existe" })
    ).toBeVisible()
  }
)

test(
  "la web llega al API por el mismo origen",
  { tag: "@humo" },
  async ({ request }) => {
    const respuesta = await request.get("/api/salud")

    expect(respuesta.ok()).toBe(true)
  }
)

test(
  "la página no se desborda a lo ancho",
  { tag: "@humo" },
  async ({ page }) => {
    await page.goto("/")

    const { ancho, visible } = await page.evaluate(() => ({
      ancho: document.documentElement.scrollWidth,
      visible: document.documentElement.clientWidth,
    }))
    expect(ancho).toBeLessThanOrEqual(visible)
  }
)
