import { AxiosError, AxiosHeaders } from "axios"
import { describe, expect, it } from "vitest"

import { debeReintentar } from "./consultas"

const conEstado = (status: number) =>
  new AxiosError("falla", undefined, undefined, undefined, {
    status,
    statusText: "",
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

describe("debeReintentar", () => {
  it.each([400, 401, 403, 404, 409, 422, 429])(
    "no repite una respuesta %d",
    (status) => {
      expect(debeReintentar(0, conEstado(status))).toBe(false)
    }
  )

  it("repite una vez una falla del servidor", () => {
    expect(debeReintentar(0, conEstado(503))).toBe(true)
    expect(debeReintentar(1, conEstado(503))).toBe(false)
  })

  it("no repite un error de programación", () => {
    expect(debeReintentar(0, new TypeError("forma inesperada"))).toBe(false)
  })

  it("repite una vez si no hubo respuesta", () => {
    expect(debeReintentar(0, new AxiosError("sin red"))).toBe(true)
  })
})
