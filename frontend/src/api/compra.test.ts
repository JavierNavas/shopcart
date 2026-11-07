import { AxiosError, type InternalAxiosRequestConfig } from "axios"
import { beforeEach, describe, expect, it } from "vitest"

import {
  cancelarCheckout,
  iniciarCheckout,
  obtenerCheckout,
  pagarCheckout,
} from "./checkout"
import { cliente, fijarToken } from "./cliente"
import {
  actualizarDireccion,
  crearDireccion,
  eliminarDireccion,
  listarDirecciones,
  type DatosDireccion,
} from "./direcciones"
import { cancelarPedido, listarPedidos, obtenerPedido } from "./pedidos"

type Manejador = (config: InternalAxiosRequestConfig) => {
  status: number
  data?: unknown
}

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

const peticion = (p: InternalAxiosRequestConfig) => `${p.method} ${p.url}`
const cuerpo = (p: InternalAxiosRequestConfig) =>
  JSON.parse(p.data as string) as unknown

const DIRECCION: DatosDireccion = {
  nombreRecibe: "Ana",
  linea1: "6a avenida",
  linea2: null,
  zona: 10,
  municipio: "Guatemala",
  departamento: "Guatemala",
  telefono: "55551234",
  referencias: null,
}

beforeEach(() => {
  fijarToken("jwt")
})

describe("direcciones", () => {
  it("lista desde items", async () => {
    servidor(() => ({ status: 200, data: { items: [{ idDireccion: 1 }] } }))

    await expect(listarDirecciones()).resolves.toEqual([{ idDireccion: 1 }])
  })

  it("crear y actualizar devuelven la dirección", async () => {
    const peticiones = servidor(() => ({
      status: 200,
      data: { direccion: { idDireccion: 4 } },
    }))

    await expect(crearDireccion(DIRECCION)).resolves.toEqual({ idDireccion: 4 })
    await actualizarDireccion(4, DIRECCION)
    await eliminarDireccion(4)

    expect(peticiones.map(peticion)).toEqual([
      "post /direcciones",
      "put /direcciones/4",
      "delete /direcciones/4",
    ])
    expect(cuerpo(peticiones[0])).toEqual(DIRECCION)
  })
})

describe("checkout", () => {
  it("inicia, consulta y cancela desde la clave checkout", async () => {
    const peticiones = servidor(() => ({
      status: 200,
      data: { checkout: { idCheckout: 3 } },
    }))

    await expect(iniciarCheckout(8)).resolves.toEqual({ idCheckout: 3 })
    await obtenerCheckout(3)
    await cancelarCheckout(3)

    expect(cuerpo(peticiones[0])).toEqual({ idDireccion: 8 })
    expect(peticiones.map(peticion)).toEqual([
      "post /checkout",
      "get /checkout/3",
      "delete /checkout/3",
    ])
  })

  it("el pago lleva la clave en la cabecera y solo los últimos 4 dígitos", async () => {
    const peticiones = servidor(() => ({
      status: 201,
      data: { pedido: { idPedido: 9 } },
    }))

    const pedido = await pagarCheckout(3, "clave-1", {
      totalEsperado: 155.5,
      ultimosDigitos: "4242",
    })

    expect(pedido).toEqual({ idPedido: 9 })
    expect(peticion(peticiones[0])).toBe("post /checkout/3/pagar")
    expect(peticiones[0].headers.get("Idempotency-Key")).toBe("clave-1")
    expect(cuerpo(peticiones[0])).toEqual({
      totalEsperado: 155.5,
      tarjeta: { ultimosDigitos: "4242" },
    })
    expect(peticiones[0].timeout).toBeGreaterThan(0)
  })
})

describe("pedidos", () => {
  it("lista con página y estado, sin filtros vacíos", async () => {
    const peticiones = servidor(() => ({
      status: 200,
      data: { items: [], page: 2, pageSize: 10, total: 0 },
    }))

    await listarPedidos({ page: 2, pageSize: 10, estado: "Pagado" })
    await listarPedidos({ page: 1, pageSize: 10 })

    expect(peticiones[0].params).toEqual({
      page: 2,
      pageSize: 10,
      estado: "Pagado",
    })
    expect(peticiones[1].params).toEqual({ page: 1, pageSize: 10 })
  })

  it("el detalle sale de la clave pedido", async () => {
    servidor(() => ({ status: 200, data: { pedido: { idPedido: 7 } } }))

    await expect(obtenerPedido(7)).resolves.toEqual({ idPedido: 7 })
  })

  it("cancelar pide el cambio de estado", async () => {
    const peticiones = servidor(() => ({
      status: 200,
      data: { pedido: { idPedido: 7, estado: "Cancelado" } },
    }))

    await cancelarPedido(7)

    expect(peticion(peticiones[0])).toBe("post /pedidos/7/estado")
    expect(cuerpo(peticiones[0])).toEqual({ estado: "Cancelado" })
  })
})
