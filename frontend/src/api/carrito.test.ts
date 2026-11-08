import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  agregarAlCarrito,
  aplicarCupon,
  cambiarCantidad,
  esperarColaCarrito,
  leerTokenCarrito,
  obtenerCarrito,
  quitarCupon,
  quitarDelCarrito,
  vaciarCarrito,
} from "./carrito"
import { cliente, fijarToken } from "./cliente"

const CLAVE = "shopcart-carrito-token"
const TOKEN = "11111111-1111-4111-8111-111111111111"
const OTRO_TOKEN = "22222222-2222-4222-8222-222222222222"

const carrito = (tokenInvitado: string | null = null) => ({
  tokenInvitado,
  lineas: [],
  cupon: null,
  resumen: { cantidadArticulos: 0, subtotal: 0, descuento: 0, total: 0 },
})

type Respuesta = { status: number; data?: unknown }
type Manejador = (config: InternalAxiosRequestConfig) => Respuesta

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

const responde = (tokenInvitado: string | null = null) =>
  servidor(() => ({
    status: 200,
    data: { carrito: carrito(tokenInvitado) },
  }))

const tokenEnviado = (config: InternalAxiosRequestConfig) =>
  config.headers.get("X-Carrito-Token") as string | undefined

/** jsdom no trae Web Locks: esta cola por nombre atiende en orden de llegada, como el navegador. */
function colaDeLocks() {
  const colas = new Map<string, Promise<unknown>>()
  vi.stubGlobal("navigator", {
    locks: {
      request: (nombre: string, tarea: () => Promise<unknown>) => {
        const turno = (colas.get(nombre) ?? Promise.resolve()).then(tarea)
        colas.set(
          nombre,
          turno.catch(() => {})
        )
        return turno
      },
    },
  })
}

describe("token del carrito de invitado", () => {
  beforeEach(() => {
    localStorage.clear()
    fijarToken(null)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("el primer agregar va sin token y guarda el que devuelve el API", async () => {
    const peticiones = responde(TOKEN)

    await agregarAlCarrito(7, 2)

    expect(tokenEnviado(peticiones[0])).toBeUndefined()
    expect(JSON.parse(peticiones[0].data as string)).toEqual({
      idVariante: 7,
      cantidad: 2,
    })
    expect(localStorage.getItem(CLAVE)).toBe(TOKEN)
  })

  it("las siguientes peticiones del invitado envían el token", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    const peticiones = responde(TOKEN)

    await obtenerCarrito(false)
    await cambiarCantidad(7, 3)
    await quitarDelCarrito(7)
    await vaciarCarrito()

    expect(peticiones.map(tokenEnviado)).toEqual([TOKEN, TOKEN, TOKEN, TOKEN])
    expect(peticiones.map((p) => `${p.method} ${p.url}`)).toEqual([
      "get /carrito",
      "put /carrito/items/7",
      "delete /carrito/items/7",
      "delete /carrito",
    ])
  })

  it("un token con otro formato se descarta: el API lo rechazaría siempre", async () => {
    localStorage.setItem(CLAVE, "no-es-un-uuid")
    const peticiones = responde()

    await obtenerCarrito(false)

    expect(tokenEnviado(peticiones[0])).toBeUndefined()
    expect(localStorage.getItem(CLAVE)).toBeNull()
  })

  it("el API reemplaza un token vencido por uno nuevo", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    responde(OTRO_TOKEN)

    await agregarAlCarrito(7, 1)

    expect(leerTokenCarrito()).toBe(OTRO_TOKEN)
  })

  it("una respuesta sin token no borra el guardado", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    responde(null)

    await obtenerCarrito(false)

    expect(leerTokenCarrito()).toBe(TOKEN)
  })

  it("sin almacenamiento disponible el carrito sigue funcionando", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado")
    })
    const peticiones = responde(TOKEN)

    await expect(agregarAlCarrito(7, 1)).resolves.toMatchObject({
      tokenInvitado: TOKEN,
    })
    expect(tokenEnviado(peticiones[0])).toBeUndefined()
  })

  it("con sesión no se envía el token: el dueño sale del JWT", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    fijarToken("jwt")
    const peticiones = responde()

    await agregarAlCarrito(7, 1)

    expect(tokenEnviado(peticiones[0])).toBeUndefined()
  })

  it("dos agregar seguidos sin token no crean dos carritos", async () => {
    colaDeLocks()
    const peticiones = servidor((config) => ({
      status: 200,
      data: { carrito: carrito(tokenEnviado(config) ?? TOKEN) },
    }))

    await Promise.all([agregarAlCarrito(7, 1), agregarAlCarrito(8, 1)])

    expect(peticiones.map(tokenEnviado)).toEqual([undefined, TOKEN])
  })
})

describe("fusión al entrar", () => {
  beforeEach(() => {
    localStorage.clear()
    fijarToken("jwt")
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("el cliente con token fusiona y lo olvida, sin pedir el carrito otra vez", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    const peticiones = responde()

    await obtenerCarrito(true)

    expect(peticiones).toHaveLength(1)
    expect(`${peticiones[0].method} ${peticiones[0].url}`).toBe(
      "post /carrito/fusionar"
    )
    expect(tokenEnviado(peticiones[0])).toBe(TOKEN)
    expect(leerTokenCarrito()).toBeNull()
  })

  it("si la fusión falla conserva el token para reintentar", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    servidor(() => ({ status: 503 }))

    await expect(obtenerCarrito(true)).rejects.toThrow()

    expect(leerTokenCarrito()).toBe(TOKEN)
  })

  it("al reintentar fusiona lo que había quedado pendiente", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    let intentos = 0
    const peticiones = servidor(() =>
      ++intentos === 1
        ? { status: 503 }
        : { status: 200, data: { carrito: carrito() } }
    )

    await expect(obtenerCarrito(true)).rejects.toThrow()
    await obtenerCarrito(true)

    expect(peticiones.map((p) => p.url)).toEqual([
      "/carrito/fusionar",
      "/carrito/fusionar",
    ])
    expect(leerTokenCarrito()).toBeNull()
  })

  it("el cliente sin token solo pide su carrito", async () => {
    const peticiones = responde()

    await obtenerCarrito(true)

    expect(peticiones.map((p) => `${p.method} ${p.url}`)).toEqual([
      "get /carrito",
    ])
  })

  it("dos pestañas que abren a la vez fusionan una sola vez", async () => {
    colaDeLocks()
    localStorage.setItem(CLAVE, TOKEN)
    const peticiones = responde()

    await Promise.all([obtenerCarrito(true), obtenerCarrito(true)])

    expect(peticiones.map((p) => `${p.method} ${p.url}`)).toEqual([
      "post /carrito/fusionar",
      "get /carrito",
    ])
  })
})

describe("cupón", () => {
  beforeEach(() => {
    localStorage.clear()
    fijarToken("jwt")
  })

  it("aplica y quita el cupón", async () => {
    const peticiones = responde()

    await aplicarCupon("AHORRA50")
    await quitarCupon()

    expect(peticiones.map((p) => `${p.method} ${p.url}`)).toEqual([
      "post /carrito/cupon",
      "delete /carrito/cupon",
    ])
    expect(JSON.parse(peticiones[0].data as string)).toEqual({
      codigo: "AHORRA50",
    })
  })
})

describe("cola del carrito", () => {
  /** Servidor que retiene la primera petición hasta llamar a `soltar`. */
  function servidorRetenido() {
    let soltar = () => {}
    const barrera = new Promise<void>((resolver) => {
      soltar = resolver
    })
    const peticiones: InternalAxiosRequestConfig[] = []
    cliente.defaults.adapter = async (config) => {
      peticiones.push(config)
      if (peticiones.length === 1) await barrera
      return {
        status: 200,
        data: { carrito: carrito(config.headers.Authorization ? null : TOKEN) },
        statusText: "",
        headers: {},
        config,
      }
    }
    return { peticiones, soltar }
  }

  beforeEach(() => {
    localStorage.clear()
    fijarToken("jwt")
    colaDeLocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("salir puede esperar lo que ya está en curso", async () => {
    const { soltar } = servidorRetenido()
    const orden: string[] = []

    const cambio = agregarAlCarrito(7, 1).then(() => orden.push("cambio"))
    const espera = esperarColaCarrito().then(() => orden.push("espera"))
    soltar()
    await Promise.all([cambio, espera])

    expect(orden).toEqual(["cambio", "espera"])
  })

  it("un cambio de cliente no se envía como invitado si la sesión terminó en la cola", async () => {
    const { peticiones, soltar } = servidorRetenido()

    const primero = obtenerCarrito(true)
    const encolado = agregarAlCarrito(7, 1)
    await vi.waitFor(() => expect(peticiones).toHaveLength(1))
    fijarToken(null)
    soltar()
    await primero

    await expect(encolado).rejects.toThrow()
    expect(peticiones).toHaveLength(1)
    expect(leerTokenCarrito()).toBeNull()
  })

  it("toda llamada tiene tope de tiempo: una colgada bloquearía a las demás pestañas", async () => {
    localStorage.setItem(CLAVE, TOKEN)
    const peticiones = responde()

    await obtenerCarrito(true)
    await obtenerCarrito(true)
    await agregarAlCarrito(7, 1)

    expect(peticiones.map((p) => p.timeout)).toEqual([15_000, 15_000, 15_000])
  })
})
