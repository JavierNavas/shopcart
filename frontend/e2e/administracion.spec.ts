import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

import { ADMIN, CLIENTE, correoNuevo, entrar, OPERADOR } from "./ayudas"

const etiqueta = { tag: "@administracion" }

const unico = () =>
  `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.toUpperCase()

async function encabezados(request: APIRequestContext) {
  const sesion = await request.post("/api/auth/login", { data: ADMIN })
  const { accessToken } = (await sesion.json()) as { accessToken: string }
  return { Authorization: `Bearer ${accessToken}` }
}

async function abrir(page: Page, ruta: string, titulo: string, cuenta = ADMIN) {
  await entrar(page, cuenta)
  await expect(page).toHaveURL(/\/panel/)
  await page.goto(ruta)
  await expect(
    page.getByRole("heading", { name: titulo, level: 1 })
  ).toBeVisible()
}

const sinDesborde = async (page: Page) => {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}

const VIGENCIA = {
  vigenteDesde: "2026-01-01T00:00:00-06:00",
  vigenteHasta: "2099-12-31T23:59:59-06:00",
}

async function crearCupon(request: APIRequestContext, datos = {}) {
  const codigo = `E2E${unico()}`.slice(0, 30)
  const respuesta = await request.post("/api/admin/cupones", {
    headers: await encabezados(request),
    data: { codigo, tipo: "PORCENTAJE", valor: 10, ...VIGENCIA, ...datos },
  })
  expect(respuesta.ok()).toBe(true)
  const { cupon } = (await respuesta.json()) as { cupon: { idCupon: number } }
  return { codigo, idCupon: cupon.idCupon }
}

test.describe("bitácora", etiqueta, () => {
  const ruta = "/panel/bitacora"
  const fila = (page: Page, idEntidad: number) =>
    page.getByRole("row").filter({ hasText: `#${idEntidad}` })

  test("RF-09: muestra el cambio con quién, cuándo y los valores", async ({
    page,
    request,
  }) => {
    const { codigo, idCupon } = await crearCupon(request)
    await abrir(page, `${ruta}?modulo=Cupones&accion=CREAR`, "Bitácora")

    const renglon = fila(page, idCupon)
    await expect(renglon).toContainText("Cupones")
    await expect(renglon).toContainText("Crear")
    await expect(renglon).toContainText(/\d{4}, \d{2}:\d{2}/)

    await renglon.getByRole("button", { name: /Ver cambios/ }).click()
    const dialogo = page.getByRole("dialog")
    await expect(dialogo).toContainText("Antes")
    await expect(dialogo).toContainText("Después")
    await expect(dialogo).toContainText(codigo)
  })

  test("RF-09: los filtros viven en la URL y sobreviven a recargar", async ({
    page,
  }) => {
    await abrir(page, ruta, "Bitácora")

    await page.getByRole("combobox", { name: "Filtrar por módulo" }).click()
    await page.getByRole("option", { name: "Catálogo", exact: true }).click()
    await expect(page).toHaveURL(/modulo=Catalogo/)

    await page.getByRole("combobox", { name: "Filtrar por acción" }).click()
    await page.getByRole("option", { name: "Eliminar", exact: true }).click()
    await expect(page).toHaveURL(/accion=ELIMINAR/)

    await page.reload()
    await expect(
      page.getByRole("combobox", { name: "Filtrar por módulo" })
    ).toContainText("Catálogo")
  })

  test("filtra por fechas y dice cuando no hay resultados", async ({
    page,
  }) => {
    await abrir(page, ruta, "Bitácora")
    await expect(page.getByRole("table")).toBeVisible()

    await page.getByLabel("Hasta").fill("2020-01-01")

    await expect(page).toHaveURL(/hasta=2020-01-01/)
    await expect(
      page.getByText("No hay movimientos con esos filtros")
    ).toBeVisible()

    await page.getByRole("button", { name: "Limpiar filtros" }).click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("una URL inválida se ignora", async ({ page }) => {
    await abrir(
      page,
      `${ruta}?modulo=Nada&accion=X&desde=ayer&page=-1`,
      "Bitácora"
    )

    await expect(page.getByRole("table")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Limpiar filtros" })
    ).toBeHidden()
  })

  test("el operador no entra", async ({ page }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    await expect(page.getByText("No tienes permiso")).toBeVisible()
  })

  test("el cliente no entra", async ({ page }) => {
    await entrar(page, CLIENTE)
    await expect(page).not.toHaveURL(/\/entrar/)
    await page.goto(ruta)
    await expect(
      page.getByRole("heading", { name: "Bitácora", level: 1 })
    ).toBeHidden()
  })

  test("si falla la carga ofrece reintentar", async ({ page }) => {
    let fallar = true
    await page.route(/\/api\/admin\/bitacora/, (ruta) =>
      fallar
        ? ruta.fulfill({ status: 503, json: { error: { message: "Caído" } } })
        : ruta.fallback()
    )
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    const reintentar = page.getByRole("button", { name: "Reintentar" })
    await expect(reintentar).toBeVisible({ timeout: 15_000 })

    fallar = false
    await reintentar.click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("cabe sin desborde a 390 px", async ({ page, request }) => {
    const { idCupon } = await crearCupon(request)
    await page.setViewportSize({ width: 390, height: 844 })
    await abrir(page, `${ruta}?modulo=Cupones`, "Bitácora")

    await expect(fila(page, idCupon)).toBeVisible()
    await sinDesborde(page)

    await fila(page, idCupon)
      .getByRole("button", { name: /Ver cambios/ })
      .click()
    await expect(page.getByRole("dialog")).toContainText("Después")
    await sinDesborde(page)
  })
})

test.describe("usuarios", etiqueta, () => {
  const ruta = "/panel/usuarios"

  async function crearUsuario(request: APIRequestContext, rol = "CLIENTE") {
    const cuenta = { correo: correoNuevo(), contrasena: "Segura1234" }
    const respuesta = await request.post("/api/usuarios", {
      headers: await encabezados(request),
      data: { ...cuenta, nombres: "Usuario", apellidos: unico(), rol },
    })
    expect(respuesta.ok()).toBe(true)
    return cuenta
  }

  const fila = (page: Page, correo: string) =>
    page.getByRole("row").filter({ hasText: correo })

  const abrirCon = (page: Page, correo: string) =>
    abrir(page, `${ruta}?q=${encodeURIComponent(correo)}`, "Usuarios")

  const entra = async (request: APIRequestContext, cuenta: typeof ADMIN) => {
    const sesion = await request.post("/api/auth/login", { data: cuenta })
    return sesion.ok()
      ? ((await sesion.json()) as { usuario: { rol: string } }).usuario.rol
      : null
  }

  test("RF-01: busca y muestra nombre, rol y estado", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request, "OPERADOR")
    await abrirCon(page, cuenta.correo)

    const renglon = fila(page, cuenta.correo)
    await expect(renglon).toContainText("Operador")
    await expect(renglon).toContainText("Activo")
    await expect(page.getByRole("row")).toHaveCount(2)
  })

  test("RF-01: crea un operador y puede entrar", async ({ page, request }) => {
    await abrir(page, ruta, "Usuarios")
    const correo = correoNuevo()

    await page.getByRole("button", { name: "Nuevo usuario" }).click()
    const dialogo = page.getByRole("dialog", { name: "Nuevo usuario" })
    await dialogo.getByLabel("Nombres").fill("Luis")
    await dialogo.getByLabel("Apellidos").fill("Pérez")
    await dialogo.getByLabel("Correo").fill(correo)
    await dialogo.getByLabel("Contraseña").fill("Segura1234")
    await dialogo.getByRole("radio", { name: "Operador" }).click()
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()

    await expect(page.getByText("Usuario creado")).toBeVisible()
    await expect(dialogo).toBeHidden()
    expect(await entra(request, { correo, contrasena: "Segura1234" })).toBe(
      "OPERADOR"
    )
  })

  test("RF-01: valida el formulario y avisa si el correo ya existe", async ({
    page,
    request,
  }) => {
    const existente = await crearUsuario(request)
    await abrir(page, ruta, "Usuarios")

    await page.getByRole("button", { name: "Nuevo usuario" }).click()
    const dialogo = page.getByRole("dialog", { name: "Nuevo usuario" })
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()
    await expect(dialogo.getByText("Escribe los nombres")).toBeVisible()
    await expect(dialogo.getByText("Escribe un correo válido")).toBeVisible()

    await dialogo.getByLabel("Nombres").fill("Luis")
    await dialogo.getByLabel("Apellidos").fill("Pérez")
    await dialogo.getByLabel("Correo").fill(existente.correo)
    await dialogo.getByLabel("Contraseña").fill("debil")
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()
    await expect(dialogo.getByText(/al menos 8 caracteres/)).toBeVisible()

    await dialogo.getByLabel("Contraseña").fill("Segura1234")
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()
    await expect(dialogo.getByText(/ya está registrado/)).toBeVisible()
  })

  test("RF-01: cambiar el rol aplica al entrar de nuevo", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request, "CLIENTE")
    await abrirCon(page, cuenta.correo)

    await page
      .getByRole("button", { name: `Cambiar rol de ${cuenta.correo}` })
      .click()
    const dialogo = page.getByRole("dialog")
    await expect(dialogo).toContainText("cierra sus sesiones")
    await dialogo.getByRole("radio", { name: "Operador" }).click()
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(page.getByText("Rol actualizado")).toBeVisible()
    await expect(fila(page, cuenta.correo)).toContainText("Operador")
    expect(await entra(request, cuenta)).toBe("OPERADOR")
  })

  test("RF-01: desactivar impide entrar y reactivar lo devuelve", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request)
    await abrirCon(page, cuenta.correo)

    await page
      .getByRole("button", { name: `Desactivar ${cuenta.correo}` })
      .click()
    await page.getByRole("button", { name: "Sí, desactivar" }).click()
    await expect(page.getByText("Cuenta desactivada")).toBeVisible()
    await expect(fila(page, cuenta.correo)).toContainText("Inactivo")
    expect(await entra(request, cuenta)).toBeNull()

    await page.getByRole("button", { name: `Activar ${cuenta.correo}` }).click()
    await page.getByRole("button", { name: "Sí, activar" }).click()
    await expect(fila(page, cuenta.correo)).toContainText("Activo")
    expect(await entra(request, cuenta)).toBe("CLIENTE")
  })

  test("si la respuesta de crear falla, la lista muestra lo que sí quedó", async ({
    page,
  }) => {
    await abrir(page, ruta, "Usuarios")
    await page.route("**/api/usuarios", async (ruta) => {
      if (ruta.request().method() !== "POST") return ruta.continue()
      await ruta.fetch()
      await ruta.fulfill({
        status: 500,
        json: { error: { code: "ERROR_INTERNO", message: "Falló" } },
      })
    })
    const correo = correoNuevo()

    await page.getByRole("button", { name: "Nuevo usuario" }).click()
    const dialogo = page.getByRole("dialog", { name: "Nuevo usuario" })
    await dialogo.getByLabel("Nombres").fill("Luis")
    await dialogo.getByLabel("Apellidos").fill("Pérez")
    await dialogo.getByLabel("Correo").fill(correo)
    await dialogo.getByLabel("Contraseña").fill("Segura1234")
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()
    await expect(dialogo.getByText("Falló")).toBeVisible()
    await dialogo.getByRole("button", { name: "Volver" }).click()

    await expect(fila(page, correo)).toBeVisible()
  })

  test("muestra en su campo el error que devuelve el API", async ({ page }) => {
    await abrir(page, ruta, "Usuarios")
    await page.route("**/api/usuarios", (ruta) =>
      ruta.request().method() === "POST"
        ? ruta.fulfill({
            status: 400,
            json: {
              error: {
                code: "VALIDACION",
                message: "Los datos enviados no son válidos",
                details: [{ campo: "body.apellidos", mensaje: "Rechazado" }],
              },
            },
          })
        : ruta.continue()
    )

    await page.getByRole("button", { name: "Nuevo usuario" }).click()
    const dialogo = page.getByRole("dialog", { name: "Nuevo usuario" })
    await dialogo.getByLabel("Nombres").fill("Luis")
    await dialogo.getByLabel("Apellidos").fill("Pérez")
    await dialogo.getByLabel("Correo").fill(correoNuevo())
    await dialogo.getByLabel("Contraseña").fill("Segura1234")
    await dialogo.getByRole("button", { name: "Crear usuario" }).click()

    await expect(dialogo.getByText("Rechazado")).toBeVisible()
    await expect(dialogo.getByLabel("Apellidos")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  test("volver en la confirmación no cambia nada", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request)
    await abrirCon(page, cuenta.correo)

    await page
      .getByRole("button", { name: `Desactivar ${cuenta.correo}` })
      .click()
    await page.getByRole("button", { name: "Volver" }).click()

    await expect(fila(page, cuenta.correo)).toContainText("Activo")
    expect(await entra(request, cuenta)).toBe("CLIENTE")
  })

  test("la propia cuenta no se puede cambiar desde la lista", async ({
    page,
  }) => {
    await abrirCon(page, ADMIN.correo)

    const renglon = fila(page, ADMIN.correo)
    await expect(renglon).toContainText("Tú")
    await expect(renglon.getByRole("button")).toHaveCount(0)
  })

  test("si el servidor rechaza el cambio lo explica", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request, "ADMIN")
    await abrirCon(page, cuenta.correo)
    await page.route("**/api/usuarios/*/estado", (ruta) =>
      ruta.fulfill({
        status: 422,
        json: {
          error: {
            code: "ULTIMO_ADMIN",
            message: "No se puede desactivar al último administrador activo",
          },
        },
      })
    )

    await page
      .getByRole("button", { name: `Desactivar ${cuenta.correo}` })
      .click()
    await page.getByRole("button", { name: "Sí, desactivar" }).click()

    await expect(page.getByText(/último administrador/)).toBeVisible()
    await expect(fila(page, cuenta.correo)).toContainText("Activo")
  })

  test("mientras se guarda el diálogo no se cierra", async ({
    page,
    request,
  }) => {
    const cuenta = await crearUsuario(request)
    await abrirCon(page, cuenta.correo)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/usuarios/*/rol", async (ruta) => {
      await espera
      await ruta.continue()
    })

    await page
      .getByRole("button", { name: `Cambiar rol de ${cuenta.correo}` })
      .click()
    await page.getByRole("radio", { name: "Operador" }).click()
    await page.getByRole("button", { name: "Guardar" }).click()
    await expect(page.getByRole("button", { name: "Volver" })).toBeDisabled()
    await page.keyboard.press("Escape")
    // Más que la animación de salida: si se cerrara, el botón ya no estaría.
    await page.waitForTimeout(500)
    await expect(page.getByRole("button", { name: "Volver" })).toBeVisible()
    soltar()

    await expect(fila(page, cuenta.correo)).toContainText("Operador")
    await expect(page.getByRole("button", { name: "Volver" })).toBeHidden()
  })

  test("S3: ordena en el servidor y lo guarda en la URL", async ({ page }) => {
    await abrir(page, ruta, "Usuarios")
    const consultas: string[] = []
    page.on("request", (peticion) => {
      if (/\/api\/usuarios\?/.test(peticion.url()))
        consultas.push(peticion.url())
    })

    await page.getByRole("button", { name: "Correo" }).click()

    await expect(page).toHaveURL(/sort=correo&order=asc/)
    await expect(
      page.getByRole("columnheader", { name: "Correo" })
    ).toHaveAttribute("aria-sort", "ascending")
    await expect
      .poll(() => consultas.some((u) => /sort=correo.*order=asc/.test(u)))
      .toBe(true)

    await page.reload()
    await expect(
      page.getByRole("columnheader", { name: "Correo" })
    ).toHaveAttribute("aria-sort", "ascending")
  })

  test("filtra por rol y estado y lo guarda en la URL", async ({ page }) => {
    await abrir(page, ruta, "Usuarios")

    await page.getByRole("combobox", { name: "Filtrar por rol" }).click()
    await page.getByRole("option", { name: "Administrador" }).click()
    await expect(page).toHaveURL(/rol=ADMIN/)
    await expect(page.getByRole("row").nth(1)).toContainText("Administrador")

    await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
    await page.getByRole("option", { name: "Inactivos" }).click()
    await expect(page).toHaveURL(/activo=false/)
  })

  test("una URL inválida se ignora", async ({ page }) => {
    await abrir(
      page,
      `${ruta}?rol=X&activo=quizas&sort=clave&order=x&page=0`,
      "Usuarios"
    )
    await expect(page.getByRole("table")).toBeVisible()
  })

  test("el operador no entra", async ({ page }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    await expect(page.getByText("No tienes permiso")).toBeVisible()
  })

  test("si falla la carga ofrece reintentar", async ({ page }) => {
    let fallar = true
    await page.route(/\/api\/usuarios\?/, (ruta) =>
      fallar
        ? ruta.fulfill({ status: 503, json: { error: { message: "Caído" } } })
        : ruta.fallback()
    )
    await entrar(page, ADMIN)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)
    const reintentar = page.getByRole("button", { name: "Reintentar" })
    await expect(reintentar).toBeVisible({ timeout: 15_000 })

    fallar = false
    await reintentar.click()
    await expect(page.getByRole("table")).toBeVisible()
  })

  for (const [ancho, alto] of [
    [390, 844],
    [820, 1180],
  ]) {
    test(`cabe sin desborde a ${ancho} px`, async ({ page, request }) => {
      const cuenta = await crearUsuario(request)
      await page.setViewportSize({ width: ancho, height: alto })
      await abrirCon(page, cuenta.correo)

      const boton = page.getByRole("button", {
        name: `Desactivar ${cuenta.correo}`,
      })
      await expect(boton).toBeInViewport({ ratio: 1 })
      await sinDesborde(page)
    })
  }
})

test.describe("cupones", etiqueta, () => {
  const ruta = "/panel/cupones"
  const fila = (page: Page, codigo: string) =>
    page.getByRole("row").filter({ hasText: codigo })
  const abrirCon = (page: Page, codigo: string) =>
    abrir(page, `${ruta}?q=${codigo}`, "Cupones")
  const dialogoDe = (page: Page, titulo: string) =>
    page.getByRole("dialog", { name: titulo })

  async function llenar(page: Page, codigo: string) {
    await page.getByRole("button", { name: "Nuevo cupón" }).click()
    const dialogo = dialogoDe(page, "Nuevo cupón")
    await dialogo.getByLabel("Código").fill(codigo)
    await dialogo.getByLabel("Valor").fill("10")
    await dialogo.getByLabel("Vigente desde").fill("2026-01-01T00:00")
    await dialogo.getByLabel("Vigente hasta").fill("2099-12-31T23:59")
    return dialogo
  }

  async function leerCupon(request: APIRequestContext, idCupon: number) {
    const respuesta = await request.get(`/api/admin/cupones/${idCupon}`, {
      headers: await encabezados(request),
    })
    return ((await respuesta.json()) as { cupon: Record<string, unknown> })
      .cupon
  }

  test("RF-07: crea un cupón de porcentaje y queda vigente", async ({
    page,
  }) => {
    await abrir(page, ruta, "Cupones")
    const codigo = `nuevo-${unico()}`.slice(0, 30)

    const dialogo = await llenar(page, codigo)
    await dialogo.getByRole("button", { name: "Crear cupón" }).click()

    await expect(page.getByText("Cupón creado")).toBeVisible()
    await expect(dialogo).toBeHidden()
    await page.goto(`${ruta}?q=${codigo}`)
    const renglon = fila(page, codigo.toUpperCase())
    await expect(renglon).toContainText("10 %")
    await expect(renglon).toContainText("Vigente")
  })

  test("RF-07: crea un cupón de monto fijo con límites y categoría", async ({
    page,
    request,
  }) => {
    await abrir(page, ruta, "Cupones")
    const codigo = `MONTO-${unico()}`.slice(0, 30)

    const dialogo = await llenar(page, codigo)
    await dialogo.getByRole("radio", { name: "Monto fijo" }).click()
    await dialogo.getByLabel("Valor").fill("25.50")
    await dialogo.getByLabel("Monto mínimo").fill("100")
    await dialogo.getByLabel("Límite total").fill("5")
    await dialogo.getByLabel("Límite por cliente").fill("1")
    await dialogo.getByRole("combobox", { name: "Categoría" }).click()
    const opcion = page.getByRole("option").nth(1)
    const categoria = (await opcion.textContent()) ?? ""
    await opcion.click()
    await dialogo.getByRole("button", { name: "Crear cupón" }).click()

    await expect(page.getByText("Cupón creado")).toBeVisible()
    await page.goto(`${ruta}?q=${codigo}`)
    await expect(fila(page, codigo)).toContainText("Q25.50")
    await expect(fila(page, codigo)).toContainText("0 / 5")
    await expect(fila(page, codigo)).toContainText(categoria)

    const lista = await request.get(`/api/admin/cupones?q=${codigo}`, {
      headers: await encabezados(request),
    })
    const { items } = (await lista.json()) as {
      items: { montoMinimo: number; limitePorCliente: number }[]
    }
    expect(items[0]).toMatchObject({ montoMinimo: 100, limitePorCliente: 1 })
  })

  test("RF-07: valida el formulario y avisa si el código ya existe", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrir(page, ruta, "Cupones")

    await page.getByRole("button", { name: "Nuevo cupón" }).click()
    const dialogo = dialogoDe(page, "Nuevo cupón")
    await dialogo.getByRole("button", { name: "Crear cupón" }).click()
    await expect(dialogo.getByText(/De 3 a 30 letras/)).toBeVisible()
    await expect(dialogo.getByText("Escribe un monto")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialogo).toBeHidden()

    const segundo = await llenar(page, codigo)
    await segundo.getByLabel("Valor").fill("150")
    await segundo.getByLabel("Vigente hasta").fill("2025-01-01T00:00")
    await segundo.getByRole("button", { name: "Crear cupón" }).click()
    await expect(segundo.getByText(/no puede pasar de 100/)).toBeVisible()
    await expect(segundo.getByText(/posterior/)).toBeVisible()

    await segundo.getByLabel("Valor").fill("10")
    await segundo.getByLabel("Vigente hasta").fill("2099-12-31T23:59")
    await segundo.getByRole("button", { name: "Crear cupón" }).click()
    await expect(segundo.getByText(/Ya existe un cupón/)).toBeVisible()
    await expect(segundo).toBeVisible()
  })

  test("RF-07: al editar conserva el código, la hora y la categoría", async ({
    page,
    request,
  }) => {
    const { codigo, idCupon } = await crearCupon(request, {
      vigenteHasta: "2099-06-15T17:45:30-06:00",
      limiteTotal: 9,
    })
    const antes = await leerCupon(request, idCupon)
    await abrirCon(page, codigo)

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await expect(dialogo.getByLabel("Código")).toBeDisabled()
    await expect(dialogo.getByLabel("Vigente hasta")).toHaveValue(
      "2099-06-15T17:45:30"
    )
    await dialogo.getByLabel("Valor").fill("15")
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo).toBeHidden()
    await expect(fila(page, codigo)).toContainText("15 %")
    const despues = await leerCupon(request, idCupon)
    expect(despues).toMatchObject({
      valor: 15,
      codigo,
      vigenteDesde: antes.vigenteDesde,
      vigenteHasta: antes.vigenteHasta,
      limiteTotal: 9,
    })
  })

  test("RF-07: desactiva desde la edición y filtra inactivos", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await dialogo.getByRole("checkbox", { name: "Cupón activo" }).click()
    await dialogo.getByRole("button", { name: "Guardar" }).click()
    await expect(fila(page, codigo)).toContainText("Inactivo")

    await page.getByRole("combobox", { name: "Filtrar por estado" }).click()
    await page.getByRole("option", { name: "Inactivos" }).click()
    await expect(page).toHaveURL(/activo=false/)
    await expect(fila(page, codigo)).toBeVisible()

    await page.reload()
    await expect(fila(page, codigo)).toContainText("Inactivo")
    await expect(
      page.getByRole("combobox", { name: "Filtrar por estado" })
    ).toContainText("Inactivos")
  })

  test("muestra si está programado o vencido", async ({ page, request }) => {
    const programado = await crearCupon(request, {
      vigenteDesde: "2098-01-01T00:00:00-06:00",
    })
    await abrirCon(page, programado.codigo)
    await expect(fila(page, programado.codigo)).toContainText("Programado")

    const vencido = await crearCupon(request, {
      vigenteDesde: "2020-01-01T00:00:00-06:00",
      vigenteHasta: "2020-02-01T00:00:00-06:00",
    })
    await page.goto(`${ruta}?q=${vencido.codigo}`)
    await expect(fila(page, vencido.codigo)).toContainText("Vencido")
  })

  test("elimina un cupón sin usos tras confirmar", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)

    await page.getByRole("button", { name: `Eliminar ${codigo}` }).click()
    await page.getByRole("button", { name: "Volver" }).click()
    await expect(fila(page, codigo)).toBeVisible()

    await page.getByRole("button", { name: `Eliminar ${codigo}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(page.getByText("Cupón eliminado")).toBeVisible()
    await expect(fila(page, codigo)).toHaveCount(0)
  })

  test("si ya tenía usos avisa que solo se desactivó", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)
    await page.route("**/api/admin/cupones/*", (ruta) =>
      ruta.request().method() === "DELETE"
        ? ruta.fulfill({ json: { accion: "DESACTIVADO" } })
        : ruta.continue()
    )

    await page.getByRole("button", { name: `Eliminar ${codigo}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(page.getByText(/se desactivó/)).toBeVisible()
  })

  test("guardar sin tocar las fechas no las altera y registra solo lo cambiado", async ({
    page,
    request,
  }) => {
    const { codigo, idCupon } = await crearCupon(request, {
      vigenteDesde: "2026-01-01T00:00:00.775-06:00",
      vigenteHasta: "2099-01-01T00:00:00.775-06:00",
    })
    const antes = await leerCupon(request, idCupon)
    await abrirCon(page, codigo)

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await dialogo.getByRole("checkbox", { name: "Cupón activo" }).click()
    await dialogo.getByRole("button", { name: "Guardar" }).click()
    await expect(fila(page, codigo)).toContainText("Inactivo")

    expect(await leerCupon(request, idCupon)).toMatchObject({
      vigenteDesde: antes.vigenteDesde,
      vigenteHasta: antes.vigenteHasta,
    })
    await page.goto("/panel/bitacora?modulo=Cupones&accion=DESACTIVAR")
    await expect(
      page.getByRole("row").filter({ hasText: `#${idCupon}` })
    ).toBeVisible()
  })

  test("reabrir el diálogo muestra los datos del cupón elegido", async ({
    page,
    request,
  }) => {
    const a = await crearCupon(request, { valor: 11 })
    const b = await crearCupon(request, { valor: 22 })
    await abrir(page, ruta, "Cupones")
    await page.getByRole("button", { name: `Editar ${a.codigo}` }).click()
    await expect(
      dialogoDe(page, `Editar ${a.codigo}`).getByLabel("Valor (%)")
    ).toHaveValue("11.00")

    // Sin esperar la animación de salida: el formulario anterior sigue montado.
    await page.evaluate((codigo) => {
      const boton = (nombre: string) =>
        [...document.querySelectorAll("button")].find(
          (b) =>
            b.textContent === nombre || b.getAttribute("aria-label") === nombre
        )
      boton("Volver")?.click()
      boton(`Editar ${codigo}`)?.click()
    }, b.codigo)

    await expect(
      dialogoDe(page, `Editar ${b.codigo}`).getByLabel("Valor (%)")
    ).toHaveValue("22.00")
  })

  test("si falla eliminar lo dice, no que falló guardar", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)
    await page.route("**/api/admin/cupones/*", (ruta) =>
      ruta.fulfill({
        status: 404,
        json: {
          error: { code: "NO_ENCONTRADO", message: "El cupón no existe" },
        },
      })
    )

    await page.getByRole("button", { name: `Eliminar ${codigo}` }).click()
    await page.getByRole("button", { name: "Sí, eliminar" }).click()

    await expect(page.getByText("No se pudo eliminar")).toBeVisible()
  })

  test("muestra en su campo el error que devuelve el API", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)
    await page.route("**/api/admin/cupones/*", (ruta) =>
      ruta.fulfill({
        status: 400,
        json: {
          error: {
            code: "VALIDACION",
            message: "Los datos enviados no son válidos",
            details: [{ campo: "body.limiteTotal", mensaje: "Rechazado" }],
          },
        },
      })
    )

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo.getByText("Rechazado")).toBeVisible()
    await expect(dialogo.getByLabel("Límite total")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  test("muestra el motivo si el servidor rechaza el cambio", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)
    await page.route("**/api/admin/cupones/*", (ruta) =>
      ruta.fulfill({
        status: 422,
        json: {
          error: {
            code: "VALIDACION",
            message: "El límite total no puede ser menor que los usos actuales",
          },
        },
      })
    )

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await dialogo.getByRole("button", { name: "Guardar" }).click()

    await expect(dialogo.getByText(/usos actuales/)).toBeVisible()
    await expect(dialogo).toBeVisible()
  })

  test("mientras se guarda el diálogo no se cierra", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request)
    await abrirCon(page, codigo)
    let soltar = () => {}
    const espera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    await page.route("**/api/admin/cupones/*", async (ruta) => {
      await espera
      await ruta.continue()
    })

    await page.getByRole("button", { name: `Editar ${codigo}` }).click()
    const dialogo = dialogoDe(page, `Editar ${codigo}`)
    await dialogo.getByRole("button", { name: "Guardar" }).click()
    await expect(dialogo.getByRole("button", { name: "Volver" })).toBeDisabled()
    await page.keyboard.press("Escape")
    await page.waitForTimeout(500)
    await expect(dialogo).toBeVisible()
    soltar()

    await expect(dialogo).toBeHidden()
  })

  test("el operador no entra a cupones", async ({ page }) => {
    await entrar(page, OPERADOR)
    await expect(page).toHaveURL(/\/panel/)
    await page.goto(ruta)

    await expect(page.getByText("No tienes permiso")).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Cupones", level: 1 })
    ).toHaveCount(0)
  })

  for (const ancho of [390, 820]) {
    test(`a ${ancho} px no desborda y las acciones se alcanzan`, async ({
      page,
      request,
    }) => {
      const { codigo } = await crearCupon(request)
      await page.setViewportSize({ width: ancho, height: 800 })
      await abrirCon(page, codigo)

      await expect(
        page.getByRole("button", { name: `Eliminar ${codigo}` })
      ).toBeInViewport({ ratio: 1 })
      await sinDesborde(page)
    })
  }

  test("a 820 px se ve hasta cuándo vale y cuántos usos lleva", async ({
    page,
    request,
  }) => {
    const { codigo } = await crearCupon(request, { limiteTotal: 7 })
    await page.setViewportSize({ width: 820, height: 800 })
    await abrirCon(page, codigo)

    const renglon = fila(page, codigo)
    await expect(renglon.getByText("Hasta 31 dic 2099")).toBeVisible()
    await expect(renglon.getByText("Usos: 0 / 7")).toBeVisible()
  })

  test("el formulario dice en qué unidad va el valor", async ({ page }) => {
    await abrir(page, ruta, "Cupones")

    await page.getByRole("button", { name: "Nuevo cupón" }).click()
    const dialogo = dialogoDe(page, "Nuevo cupón")
    await expect(dialogo.getByLabel("Valor (%)")).toBeVisible()
    await dialogo.getByRole("radio", { name: "Monto fijo" }).click()
    await expect(dialogo.getByLabel("Valor (Q)")).toBeVisible()
  })
})

test(
  "a 820 px el buscador de usuarios conserva un ancho útil",
  etiqueta,
  async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 800 })
    await abrir(page, "/panel/usuarios", "Usuarios")

    const caja = await page.getByRole("searchbox").boundingBox()
    expect(caja?.width).toBeGreaterThanOrEqual(240)
  }
)
