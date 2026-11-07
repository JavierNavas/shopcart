import type { AxiosRequestConfig, AxiosResponse } from "axios"

import { cliente, obtenerToken, porTurnos } from "@/api/cliente"

export type ProblemaLinea = "NO_DISPONIBLE" | "EXISTENCIA_INSUFICIENTE"

export interface LineaCarrito {
  idVariante: number
  sku: string
  nombreProducto: string
  imagenUrl: string | null
  atributos: Record<string, string>
  precioUnitario: number
  cantidad: number
  totalLinea: number
  existenciaDisponible: number
  problema: ProblemaLinea | null
}

export interface Carrito {
  tokenInvitado: string | null
  /** Reserva vigente de este carrito: mientras no cambie, se puede retomar el pago. */
  idCheckoutActivo: number | null
  /** Lo que le queda a esa reserva; al llegar a cero hay que volver a leer el carrito. */
  segundosReserva: number | null
  lineas: LineaCarrito[]
  cupon: { codigo: string; problema: string | null } | null
  resumen: {
    cantidadArticulos: number
    subtotal: number
    descuento: number
    total: number
  }
}

type Respuesta = AxiosResponse<{ carrito: Carrito }>
type Opciones = Pick<AxiosRequestConfig, "headers" | "timeout">

const CLAVE = "shopcart-carrito-token"
const CABECERA = "X-Carrito-Token"
// La cola es entre pestañas: sin tope, una petición colgada bloquearía el carrito en todas.
const TIEMPO_MAXIMO = 15_000
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Un token con otro formato haría que el API rechazara cada petición, así que se descarta. */
export function leerTokenCarrito(): string | null {
  try {
    const guardado = localStorage.getItem(CLAVE)
    if (guardado === null || UUID.test(guardado)) return guardado
    localStorage.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento el carrito de invitado dura lo que dure la petición.
  }
  return null
}

function guardarToken(token: string) {
  try {
    localStorage.setItem(CLAVE, token)
  } catch {
    // Ver leerTokenCarrito.
  }
}

function olvidarToken() {
  try {
    localStorage.removeItem(CLAVE)
  } catch {
    // Ver leerTokenCarrito.
  }
}

const conToken = (token: string): Opciones => ({
  timeout: TIEMPO_MAXIMO,
  headers: { [CABECERA]: token },
})

// Con sesión el dueño sale del JWT; el token solo identifica al invitado.
function opcionesDelDueno(): Opciones {
  const token = leerTokenCarrito()
  return token && !obtenerToken() ? conToken(token) : { timeout: TIEMPO_MAXIMO }
}

// Todo va por turnos, también entre pestañas: el token se lee dentro de la cola, así un segundo
// "agregar" ve el token del primero, y una lectura no puede pisar el resultado de un cambio.
const enCola = <T>(tarea: () => Promise<T>) =>
  porTurnos("shopcart-carrito", tarea)

/** Cerrar sesión debe esperar: lo encolado salió de la cuenta que está saliendo. */
export const esperarColaCarrito = () => enCola(() => Promise.resolve())

function operar(peticion: (opciones: Opciones) => Promise<Respuesta>) {
  const conSesion = obtenerToken() !== null
  return enCola(async () => {
    // Sin esto, el cambio de un cliente saldría como invitado y lo heredaría quien entre después.
    if (conSesion && !obtenerToken()) {
      throw new Error("La sesión terminó antes de aplicar el cambio")
    }
    const { data } = await peticion(opcionesDelDueno())
    if (data.carrito.tokenInvitado) guardarToken(data.carrito.tokenInvitado)
    return data.carrito
  })
}

async function fusionar(token: string) {
  const { data } = await cliente.post<{ carrito: Carrito }>(
    "/carrito/fusionar",
    undefined,
    conToken(token)
  )
  // Se olvida solo aquí: si falla, la próxima lectura vuelve a intentarlo y no se pierde el carrito.
  olvidarToken()
  return data.carrito
}

/** Para el cliente es también el punto de fusión: cubre login, registro, recarga y reintentos. */
export function obtenerCarrito(esCliente: boolean) {
  return enCola(async () => {
    const token = esCliente ? leerTokenCarrito() : null
    if (token) return fusionar(token)
    const { data } = await cliente.get<{ carrito: Carrito }>(
      "/carrito",
      opcionesDelDueno()
    )
    return data.carrito
  })
}

export const agregarAlCarrito = (idVariante: number, cantidad: number) =>
  operar((opciones) =>
    cliente.post("/carrito/items", { idVariante, cantidad }, opciones)
  )

export const cambiarCantidad = (idVariante: number, cantidad: number) =>
  operar((opciones) =>
    cliente.put(`/carrito/items/${idVariante}`, { cantidad }, opciones)
  )

export const quitarDelCarrito = (idVariante: number) =>
  operar((opciones) => cliente.delete(`/carrito/items/${idVariante}`, opciones))

export const vaciarCarrito = () =>
  operar((opciones) => cliente.delete("/carrito", opciones))

export const aplicarCupon = (codigo: string) =>
  operar((opciones) => cliente.post("/carrito/cupon", { codigo }, opciones))

export const quitarCupon = () =>
  operar((opciones) => cliente.delete("/carrito/cupon", opciones))
