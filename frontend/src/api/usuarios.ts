import { cliente } from "@/api/cliente"
import type { Rol } from "@/auth/roles"

export interface UsuarioAdmin {
  idUsuario: number
  correo: string
  nombres: string
  apellidos: string
  rol: Rol
  activo: boolean
  ultimoAccesoEn: string | null
  creadoEn: string
}

export interface ConsultaUsuarios {
  busqueda?: string
  rol?: Rol
  activo?: boolean
  sort?: string
  order?: string
  page: number
  pageSize: number
}

export interface PaginaUsuarios {
  items: UsuarioAdmin[]
  page: number
  pageSize: number
  total: number
}

export interface DatosUsuario {
  correo: string
  contrasena: string
  nombres: string
  apellidos: string
  rol: Rol
}

export async function listarUsuarios(consulta: ConsultaUsuarios) {
  const { data } = await cliente.get<PaginaUsuarios>("/usuarios", {
    params: consulta,
  })
  return data
}

export async function crearUsuario(datos: DatosUsuario) {
  const { data } = await cliente.post<{ usuario: UsuarioAdmin }>(
    "/usuarios",
    datos
  )
  return data.usuario
}

export async function cambiarEstadoUsuario(idUsuario: number, activo: boolean) {
  const { data } = await cliente.patch<{ usuario: UsuarioAdmin }>(
    `/usuarios/${idUsuario}/estado`,
    { activo }
  )
  return data.usuario
}

export async function cambiarRolUsuario(idUsuario: number, rol: Rol) {
  const { data } = await cliente.patch<{ usuario: UsuarioAdmin }>(
    `/usuarios/${idUsuario}/rol`,
    { rol }
  )
  return data.usuario
}
