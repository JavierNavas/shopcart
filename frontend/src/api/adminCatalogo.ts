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

/** El API exige todos los datos juntos: se parte de lo vigente para no revertir lo que otra pestaña cambió. */
export async function actualizarCategoriaVigente(
  categoria: CategoriaAdmin,
  cambios: Partial<DatosCategoria & { activa: boolean }>
) {
  const categorias = await listarCategoriasAdmin()
  const { nombre, descripcion, activa } =
    categorias.find((c) => c.idCategoria === categoria.idCategoria) ?? categoria
  return actualizarCategoria(categoria.idCategoria, {
    nombre,
    descripcion,
    activa,
    ...cambios,
  })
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

export interface VarianteAdmin {
  idVariante: number
  sku: string
  precio: number
  activa: boolean
  atributos: Record<string, string>
  existenciaFisica: number
  existenciaReservada: number
  existenciaDisponible: number
}

export interface ProductoAdmin {
  idProducto: number
  idCategoria: number
  categoria: string
  nombre: string
  descripcion: string | null
  imagenes: string[]
  activo: boolean
  creadoEn: string
  actualizadoEn: string | null
  variantes: VarianteAdmin[]
}

interface DatosProducto {
  idCategoria: number
  nombre: string
  descripcion: string | null
  imagenes: string[]
}

export interface DatosVariante {
  sku: string
  precio: number
  existenciaInicial?: number
  atributos?: Record<string, string>
}

export type DatosProductoAdmin = DatosProducto & { activo: boolean }

export async function obtenerProductoAdmin(idProducto: number) {
  const { data } = await cliente.get<{ producto: ProductoAdmin }>(
    `${BASE}/productos/${idProducto}`
  )
  return data.producto
}

export async function crearProducto(
  datos: DatosProducto & { variantes: DatosVariante[] }
) {
  const { data } = await cliente.post<{ producto: ProductoAdmin }>(
    `${BASE}/productos`,
    datos
  )
  return data.producto
}

export async function actualizarProducto(
  idProducto: number,
  datos: DatosProductoAdmin
) {
  const { data } = await cliente.put<{ producto: ProductoAdmin }>(
    `${BASE}/productos/${idProducto}`,
    datos
  )
  return data.producto
}

export async function agregarVariante(
  idProducto: number,
  datos: DatosVariante
) {
  const { data } = await cliente.post<{ producto: ProductoAdmin }>(
    `${BASE}/productos/${idProducto}/variantes`,
    datos
  )
  return data.producto
}

export type CambiosVariante = Partial<Pick<VarianteAdmin, "precio" | "activa">>

/** El API exige precio y estado juntos: se parte de lo vigente para no revertir lo que otra pestaña cambió. */
export async function actualizarVariante(
  idProducto: number,
  variante: VarianteAdmin,
  cambios: CambiosVariante
) {
  const { variantes } = await obtenerProductoAdmin(idProducto)
  const vigente =
    variantes.find((v) => v.idVariante === variante.idVariante) ?? variante
  const { data } = await cliente.put<{ producto: ProductoAdmin }>(
    `${BASE}/variantes/${variante.idVariante}`,
    { precio: vigente.precio, activa: vigente.activa, ...cambios }
  )
  return data.producto
}
