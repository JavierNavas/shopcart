import { AxiosError, type AxiosResponse } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  checkoutDeEstaPestana,
  debeOlvidarClave,
  intentoDePago,
  leerIntento,
  olvidarCheckout,
  olvidarIntento,
  recordarCheckout,
} from "./pagoEnCurso"

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const errorApi = (status: number, code?: string) =>
  new AxiosError("fallo", undefined, undefined, undefined, {
    status,
    data: { error: { code, message: "x" } },
  } as AxiosResponse)

const clave = (idCheckout: number, digitos: string) =>
  intentoDePago(idCheckout, digitos).clave

describe("clave de idempotencia del pago", () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("genera un UUID", () => {
    expect(clave(1, "4242")).toMatch(UUID)
  })

  it("repetir el mismo pago usa la misma clave: pudo haberse cobrado", () => {
    expect(clave(1, "4242")).toBe(clave(1, "4242"))
  })

  it("sobrevive a recargar la página", () => {
    const guardada = clave(1, "4242")

    expect(JSON.stringify(leerIntento(1))).toContain(guardada)
    expect(leerIntento(1)?.ultimosDigitos).toBe("4242")
  })

  it("sin HTTPS también genera la clave: randomUUID solo existe en contextos seguros", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    })

    expect(clave(77, "4242")).toMatch(UUID_V4)
  })

  it("con un cobro en duda otra tarjeta no reemplaza el intento: perdería el pedido", () => {
    const primero = intentoDePago(1, "4242")

    expect(intentoDePago(1, "1111")).toEqual(primero)
  })

  it("resuelto el intento, otra tarjeta usa otra clave", () => {
    const anterior = clave(1, "4242")

    olvidarIntento(1)

    expect(clave(1, "1111")).not.toBe(anterior)
  })

  it("cada checkout tiene su propia clave", () => {
    expect(clave(1, "4242")).not.toBe(clave(2, "4242"))
  })

  it("olvidar el intento da una clave nueva", () => {
    const anterior = clave(1, "4242")

    olvidarIntento(1)

    expect(leerIntento(1)).toBeNull()
    expect(clave(1, "4242")).not.toBe(anterior)
  })

  it("un intento guardado que no se entiende se descarta", () => {
    sessionStorage.setItem("shopcart-pago-1", "{no es json")

    expect(leerIntento(1)).toBeNull()
  })

  it("sin almacenamiento la clave sigue estable mientras la página esté abierta", () => {
    const leer = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("bloqueado")
      })
    const escribir = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("bloqueado")
      })

    expect(clave(9, "4242")).toBe(clave(9, "4242"))

    leer.mockRestore()
    escribir.mockRestore()
  })
})

describe("cuándo se olvida la clave", () => {
  it.each([
    [402, "PAGO_RECHAZADO"],
    [409, "CHECKOUT_VENCIDO"],
    [409, "CHECKOUT_NO_ACTIVO"],
    [409, "CHECKOUT_DESACTUALIZADO"],
    [409, "TOTAL_DISTINTO"],
    [422, "IDEMPOTENCIA_CONTENIDO_DISTINTO"],
    [422, "CUPON_AGOTADO"],
  ])("el API ya decidió: %i %s", (status, codigo) => {
    expect(debeOlvidarClave(errorApi(status, codigo))).toBe(true)
  })

  it.each([
    [409, "IDEMPOTENCIA_EN_PROCESO"],
    [401, "SESION_EXPIRADA"],
    [429, "DEMASIADOS_INTENTOS"],
    [500, "ERROR_INTERNO"],
    [503, undefined],
  ])("el resultado sigue en duda: %i %s", (status, codigo) => {
    expect(debeOlvidarClave(errorApi(status, codigo))).toBe(false)
  })

  it("sin respuesta el cobro pudo haber ocurrido", () => {
    expect(debeOlvidarClave(new AxiosError("sin red"))).toBe(false)
    expect(debeOlvidarClave(new Error("otro"))).toBe(false)
  })
})

describe("checkout de esta pestaña", () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it("un intento de pago recuerda su checkout, venga de donde venga", () => {
    intentoDePago(9, "4242")

    expect(checkoutDeEstaPestana()).toBe(9)
    olvidarCheckout()
  })

  it("recuerda cuál revisar al volver al carrito", () => {
    expect(checkoutDeEstaPestana()).toBeNull()

    recordarCheckout(5)
    expect(checkoutDeEstaPestana()).toBe(5)

    olvidarCheckout()
    expect(checkoutDeEstaPestana()).toBeNull()
  })
})
