import { isAxiosError } from "axios"

import { cliente, fijarToken, renovarSesion } from "@/api/cliente"
import type { Rol } from "@/auth/roles"

export interface Usuario {
  idUsuario: number
  correo: string
  nombres: string
  apellidos: string
  rol: Rol
}

export interface Credenciales {
  correo: string
  contrasena: string
}

export interface DatosRegistro extends Credenciales {
  nombres: string
  apellidos: string
}

export async function iniciarSesion(credenciales: Credenciales) {
  const { data } = await cliente.post<{
    accessToken: string
    usuario: Usuario
  }>("/auth/login", credenciales)
  return data
}

export async function crearCuenta(datos: DatosRegistro) {
  await cliente.post("/auth/registro", datos)
}

export async function cerrarSesion() {
  await cliente.post("/auth/logout")
}

export async function obtenerPerfil() {
  const { data } = await cliente.get<{ usuario: Usuario }>("/auth/yo")
  return data.usuario
}

const esperar = (milisegundos: number) =>
  new Promise((resolver) => setTimeout(resolver, milisegundos))

const esSesionTerminada = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 401

/** Al abrir la app: una falla pasajera (reinicio del API, red) no debe sacar al usuario. */
export async function reanudarSesion(esperas = [1000, 3000]): Promise<Usuario> {
  try {
    await renovarSesion()
    return await obtenerPerfil()
  } catch (error) {
    const [espera, ...resto] = esperas
    if (esSesionTerminada(error) || espera === undefined) {
      fijarToken(null)
      throw error
    }
    await esperar(espera)
    return reanudarSesion(resto)
  }
}
