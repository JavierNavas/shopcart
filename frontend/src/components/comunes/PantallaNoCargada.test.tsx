import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { PantallaNoCargada } from "./PantallaNoCargada"

afterEach(cleanup)

describe("pantalla no cargada", () => {
  it.each([
    "Failed to fetch dynamically imported module: http://x/a.js",
    "Importing a module script failed.",
    "error loading dynamically imported module: http://x/a.js",
  ])("culpa a la conexión solo si falló la descarga: %s", (mensaje) => {
    render(<PantallaNoCargada error={new TypeError(mensaje)} />)

    expect(screen.getByText("No se pudo cargar esta pantalla")).toBeTruthy()
    expect(screen.getByText(/Revisa tu conexión/)).toBeTruthy()
  })

  it("un error de la pantalla no se presenta como falla de conexión", () => {
    render(<PantallaNoCargada error={new TypeError("x is not a function")} />)

    expect(screen.getByText("Esta pantalla tuvo un problema")).toBeTruthy()
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull()
  })
})
