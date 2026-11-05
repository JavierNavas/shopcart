import { expect, test, type Page } from "@playwright/test"

const CLIENTE = { correo: "cliente1@shopcart.gt", contrasena: "Cliente1234" }
const OPERADOR = { correo: "operador@shopcart.gt", contrasena: "Operador1234" }
const ADMIN = { correo: "admin@shopcart.gt", contrasena: "Admin1234" }

const etiqueta = { tag: "@sesion" }

async function entrar(page: Page, cuenta: typeof CLIENTE) {
  await page.goto("/entrar")
  await page.getByLabel("Correo").fill(cuenta.correo)
  await page.getByLabel("Contraseña").fill(cuenta.contrasena)
  await page.getByRole("button", { name: "Entrar" }).click()
}

const correoNuevo = () =>
  `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.gt`

test.describe("RF-01 acceso", () => {
  test(
    "un cliente entra y sigue dentro al recargar",
    etiqueta,
    async ({ page }) => {
      await entrar(page, CLIENTE)
      await expect(page.getByRole("link", { name: "Mi cuenta" })).toBeVisible()
      await expect(page.getByRole("link", { name: "Entrar" })).toBeHidden()

      await page.getByRole("link", { name: "Mi cuenta" }).click()
      await expect(page.getByText(CLIENTE.correo)).toBeVisible()

      await page.reload()
      await expect(page.getByText(CLIENTE.correo)).toBeVisible()
    }
  )

  test(
    "credenciales incorrectas muestran un error claro",
    etiqueta,
    async ({ page }) => {
      await entrar(page, { correo: correoNuevo(), contrasena: "Incorrecta1" })

      await expect(page.getByRole("alert")).toContainText("Correo o contraseña")
      await expect(page).toHaveURL(/\/entrar/)
    }
  )

  test(
    "el formulario de acceso valida antes de enviar",
    etiqueta,
    async ({ page }) => {
      await page.goto("/entrar")
      await page.getByRole("button", { name: "Entrar" }).click()

      await expect(page.getByText("Escribe tu correo")).toBeVisible()
      await expect(page.getByText("Escribe tu contraseña")).toBeVisible()
    }
  )

  test(
    "el registro explica qué le falta a la contraseña",
    etiqueta,
    async ({ page }) => {
      await page.goto("/registro")
      await page.getByLabel("Contraseña").fill("corta")
      await page.getByRole("button", { name: "Crear cuenta" }).click()

      await expect(page.getByText("al menos 8 caracteres")).toBeVisible()
    }
  )

  test(
    "crear una cuenta deja la sesión iniciada",
    etiqueta,
    async ({ page }) => {
      const correo = correoNuevo()
      await page.goto("/registro")
      await page.getByLabel("Nombres").fill("Prueba")
      await page.getByLabel("Apellidos").fill("Automática")
      await page.getByLabel("Correo").fill(correo)
      await page.getByLabel("Contraseña").fill("Segura1234")
      await page.getByRole("button", { name: "Crear cuenta" }).click()

      await page.getByRole("link", { name: "Mi cuenta" }).click()
      await expect(page.getByText(correo)).toBeVisible()
    }
  )

  test(
    "un correo ya registrado se explica en el formulario",
    etiqueta,
    async ({ page }) => {
      await page.goto("/registro")
      await page.getByLabel("Nombres").fill("Prueba")
      await page.getByLabel("Apellidos").fill("Repetida")
      await page.getByLabel("Correo").fill(CLIENTE.correo)
      await page.getByLabel("Contraseña").fill("Segura1234")
      await page.getByRole("button", { name: "Crear cuenta" }).click()

      await expect(page.getByRole("alert")).toContainText("correo")
      await expect(page).toHaveURL(/\/registro/)
    }
  )

  test(
    "cerrar sesión la termina también al recargar",
    etiqueta,
    async ({ page }) => {
      await entrar(page, CLIENTE)
      await page.getByRole("link", { name: "Mi cuenta" }).click()
      await page.getByRole("button", { name: "Cerrar sesión" }).click()

      await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible()
      await page.reload()
      await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible()
    }
  )
})

test.describe("Renovación del token", () => {
  test(
    "un token vencido se renueva sin que el usuario lo note",
    etiqueta,
    async ({ page }) => {
      await entrar(page, CLIENTE)
      await expect(page.getByRole("link", { name: "Mi cuenta" })).toBeVisible()

      // El API responde 401 a la primera petición, como con un token vencido.
      let vencido = true
      await page.route("**/api/auth/yo", async (ruta) => {
        if (vencido) {
          vencido = false
          await ruta.fulfill({
            status: 401,
            json: { error: { code: "TOKEN" } },
          })
        } else {
          await ruta.continue()
        }
      })
      const renovacion = page.waitForResponse("**/api/auth/refresh")

      await page.getByRole("link", { name: "Mi cuenta" }).click()

      expect((await renovacion).status()).toBe(200)
      await expect(page.getByText(CLIENTE.correo)).toBeVisible()
    }
  )

  test(
    "dos pestañas que recargan a la vez conservan la sesión",
    etiqueta,
    async ({ context, page }) => {
      await entrar(page, CLIENTE)
      await page.getByRole("link", { name: "Mi cuenta" }).click()
      await expect(page.getByText(CLIENTE.correo)).toBeVisible()
      const otra = await context.newPage()
      await otra.goto("/cuenta")
      await expect(otra.getByText(CLIENTE.correo)).toBeVisible()

      await Promise.all([page.reload(), otra.reload()])

      await expect(page.getByText(CLIENTE.correo)).toBeVisible()
      await expect(otra.getByText(CLIENTE.correo)).toBeVisible()
    }
  )

  test(
    "sin sesión no se pide renovar al abrir la tienda",
    etiqueta,
    async ({ page }) => {
      let renovaciones = 0
      page.on("request", (peticion) => {
        if (peticion.url().includes("/api/auth/refresh")) renovaciones += 1
      })

      await page.goto("/")
      await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible()

      expect(renovaciones).toBe(0)
    }
  )
})

test.describe("Rutas y menú por rol", () => {
  test(
    "sin sesión, una ruta protegida pide entrar y luego regresa",
    etiqueta,
    async ({ page }) => {
      await page.goto("/cuenta")
      await expect(page).toHaveURL(/\/entrar/)

      await page.getByLabel("Correo").fill(CLIENTE.correo)
      await page.getByLabel("Contraseña").fill(CLIENTE.contrasena)
      await page.getByRole("button", { name: "Entrar" }).click()

      await expect(page).toHaveURL(/\/cuenta$/)
    }
  )

  test("un cliente no entra al panel", etiqueta, async ({ page }) => {
    await entrar(page, CLIENTE)
    await expect(page.getByRole("link", { name: "Mi cuenta" })).toBeVisible()

    await page.goto("/panel")

    await expect(
      page.getByRole("heading", { name: "No tienes permiso" })
    ).toBeVisible()
  })

  test(
    "el operador ve su menú, sin las opciones de administración",
    etiqueta,
    async ({ page }) => {
      await entrar(page, OPERADOR)
      await expect(page).toHaveURL(/\/panel/)

      const menu = page.getByRole("navigation", { name: "Menú del panel" })
      await expect(menu.getByRole("link", { name: "Pedidos" })).toBeVisible()
      await expect(menu.getByRole("link", { name: "Inventario" })).toBeVisible()
      await expect(menu.getByRole("link", { name: "Usuarios" })).toBeHidden()
      await expect(menu.getByRole("link", { name: "Bitácora" })).toBeHidden()
    }
  )

  test(
    "el operador no entra a una pantalla de administración por la URL",
    etiqueta,
    async ({ page }) => {
      await entrar(page, OPERADOR)
      await expect(page).toHaveURL(/\/panel/)

      await page.goto("/panel/usuarios")

      await expect(
        page.getByRole("heading", { name: "No tienes permiso" })
      ).toBeVisible()
    }
  )

  test("el administrador ve el menú completo", etiqueta, async ({ page }) => {
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)

    const menu = page.getByRole("navigation", { name: "Menú del panel" })
    for (const opcion of [
      "Panel",
      "Pedidos",
      "Productos",
      "Inventario",
      "Cupones",
      "Usuarios",
      "Bitácora",
    ]) {
      await expect(
        menu.getByRole("link", { name: opcion, exact: true })
      ).toBeVisible()
    }
  })
})
