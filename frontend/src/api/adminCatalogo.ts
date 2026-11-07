import type { ConsultaProductos, ProductoResumen } from "@/api/catalogo"
import { cliente } from "@/api/cliente"

const BASE = "/admin/catalogo"

export interface CategoriaAdmin {
  idCategoria: number
  nombre: string
  descripcion: string | null
  activa: boolean
  cantidadProductos: number
  cantidadProductosActivos: number
  creadoEn: string
}

export interface DatosCategoria {
  nombre: string
  descripcion: string | null
}

export async function listarCategoriasAdmin() {
  const { data } = await cliente.get<{ items: CategoriaAdmin[] }>(
    `${BASE}/categorias`
  )
  return data.items
}

export async function crearCategoria(datos: DatosCategoria) {
  const { data } = await cliente.post<{ categoria: CategoriaAdmin }>(
    `${BASE}/categorias`,
    datos
  )
  return data.categoria
}

export async function actualizarCategoria(
  idCategoria: number,
  datos: DatosCategoria & { activa: boolean }
) {
  const { data } = await cliente.put<{ categoria: CategoriaAdmin }>(
    `${BASE}/categorias/${idCategoria}`,
    datos
  )
  return data.categoria
}

export async function eliminarCategoria(idCategoria: number) {
  await cliente.delete(`${BASE}/categorias/${idCategoria}`)
}

export interface ProductoAdminResumen extends ProductoResumen {
  activo: boolean
}

export interface PaginaProductosAdmin {
  items: ProductoAdminResumen[]
  page: number
  pageSize: number
  total: number
}

export async function listarProductosAdmin(consulta: ConsultaProductos) {
  const { data } = await cliente.get<PaginaProductosAdmin>(
    `${BASE}/productos`,
    { params: consulta }
  )
  return data
}

/** Con ventas no se borra: el API lo desactiva y dice cuál de las dos hizo. */
export async function eliminarProducto(idProducto: number) {
  const { data } = await cliente.delete<{
    accion: "ELIMINADO" | "DESACTIVADO"
  }>(`${BASE}/productos/${idProducto}`)
  return data
}
