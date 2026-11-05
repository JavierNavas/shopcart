import { AxiosError, type AxiosResponse } from "axios"
import { describe, expect, it } from "vitest"

import { erroresDeCampo, mensajeDeError } from "./errores"

const errorApi = (status: number, data?: unknown) =>
  new AxiosError("fallo", undefined, undefined, undefined, {
    status,
    data,
  } as AxiosResponse)

describe("mensajes de error del API", () => {
  it("usa el mensaje que manda el API", () => {
    const error = errorApi(409, {
      error: { code: "CORREO_EN_USO", message: "El correo ya está registrado" },
    })

    expect(mensajeDeError(error)).toBe("El correo ya está registrado")
  })

  it("explica la falta de conexión y qué hacer", () => {
    expect(mensajeDeError(new AxiosError("Network Error"))).toBe(
      "No hay conexión con la tienda. Revisa tu internet e inténtalo de nuevo."
    )
  })

  it("no muestra detalles internos en un error desconocido", () => {
    expect(mensajeDeError(new Error("Cannot read properties of null"))).toBe(
      "Algo falló. Inténtalo de nuevo en unos minutos."
    )
  })

  it("traduce el 429 a una espera", () => {
    expect(mensajeDeError(errorApi(429))).toBe(
      "Demasiados intentos. Espera un minuto e inténtalo de nuevo."
    )
  })

  it("reparte los detalles de validación por campo", () => {
    const error = errorApi(400, {
      error: {
        code: "VALIDACION",
        message: "Los datos enviados no son válidos",
        details: [{ campo: "body.correo", mensaje: "El correo no es válido" }],
      },
    })

    expect(erroresDeCampo(error)).toEqual({ correo: "El correo no es válido" })
  })
})
