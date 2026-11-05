import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  alPerderSesion,
  cliente,
  esperarRenovacion,
  fijarToken,
  obtenerToken,
  renovarSesion,
} from "./cliente"

type Respuesta = { status: number; data?: unknown }
type Manejador = (config: InternalAxiosRequestConfig) => Respuesta

// Servidor falso: responde lo que diga el manejador y anota cada petición.
function servidor(manejador: Manejador) {
  const peticiones: InternalAxiosRequestConfig[] = []
  cliente.defaults.adapter = async (config) => {
    peticiones.push(config)
    await Promise.resolve()
    const { status, data } = manejador(config)
    const respuesta = { status, data, statusText: "", headers: {}, config }
    if (status >= 400) {
      throw new AxiosError("fallo", undefined, config, undefined, respuesta)
    }
    return respuesta
  }
  return peticiones
}

const aRefresh = (config: InternalAxiosRequestConfig) =>
  config.url === "/auth/refresh"

const conToken = (config: InternalAxiosRequestConfig, token: string) =>
  config.headers.Authorization === `Bearer ${token}`

describe("cliente HTTP con renovación transparente", () => {
  const sesionPerdida = vi.fn()

  beforeEach(() => {
    sesionPerdida.mockClear()
    alPerderSesion(sesionPerdida)
    fijarToken("viejo")
  })

  it("envía el token en cada petición", async () => {
    const peticiones = servidor(() => ({ status: 200 }))

    await cliente.get("/auth/yo")

    expect(conToken(peticiones[0], "viejo")).toBe(true)
  })

  it("con token vencido renueva una sola vez y reintenta las peticiones en cola", async () => {
    const peticiones = servidor((config) => {
      if (aRefresh(config))
        return { status: 200, data: { accessToken: "nuevo" } }
      return conToken(config, "nuevo")
        ? { status: 200, data: config.url }
        : { status: 401 }
    })

    const respuestas = await Promise.all([
      cliente.get("/a"),
      cliente.get("/b"),
      cliente.get("/c"),
    ])

    expect(respuestas.map((r) => r.data)).toEqual(["/a", "/b", "/c"])
    expect(peticiones.filter(aRefresh)).toHaveLength(1)
    expect(obtenerToken()).toBe("nuevo")
  })

  it("si la sesión ya no sirve, rechaza la cola y avisa una sola vez", async () => {
    servidor(() => ({ status: 401 }))

    const resultados = await Promise.allSettled([
      cliente.get("/a"),
      cliente.get("/b"),
    ])

    expect(resultados.map((r) => r.status)).toEqual(["rejected", "rejected"])
    expect(sesionPerdida).toHaveBeenCalledTimes(1)
    expect(obtenerToken()).toBeNull()
  })

  it("una falla temporal al renovar no cierra la sesión", async () => {
    servidor((config) => ({ status: aRefresh(config) ? 503 : 401 }))

    await expect(cliente.get("/a")).rejects.toBeInstanceOf(AxiosError)

    expect(sesionPerdida).not.toHaveBeenCalled()
  })

  it("no renueva por un 401 del login: son credenciales incorrectas", async () => {
    const peticiones = servidor(() => ({ status: 401 }))

    await expect(cliente.post("/auth/login")).rejects.toBeInstanceOf(AxiosError)

    expect(peticiones.filter(aRefresh)).toHaveLength(0)
  })

  it("no renueva si nunca hubo sesión", async () => {
    fijarToken(null)
    const peticiones = servidor(() => ({ status: 401 }))

    await expect(cliente.get("/a")).rejects.toBeInstanceOf(AxiosError)

    expect(peticiones.filter(aRefresh)).toHaveLength(0)
  })

  it("reintenta una sola vez: otro 401 tras renovar no entra en bucle", async () => {
    const peticiones = servidor((config) =>
      aRefresh(config)
        ? { status: 200, data: { accessToken: "nuevo" } }
        : { status: 401 }
    )

    await expect(cliente.get("/a")).rejects.toBeInstanceOf(AxiosError)

    expect(peticiones.filter(aRefresh)).toHaveLength(1)
    expect(peticiones.filter((p) => p.url === "/a")).toHaveLength(2)
  })

  it("permite esperar a que termine una renovación en curso", async () => {
    servidor(() => ({ status: 200, data: { accessToken: "nuevo" } }))

    void renovarSesion()
    await esperarRenovacion()

    expect(obtenerToken()).toBe("nuevo")
  })

  it("esperar una renovación fallida no lanza error", async () => {
    servidor(() => ({ status: 503 }))

    void renovarSesion().catch(() => {})

    await expect(esperarRenovacion()).resolves.toBeUndefined()
  })
})
