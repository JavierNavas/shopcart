import { cliente } from "@/api/cliente"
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
