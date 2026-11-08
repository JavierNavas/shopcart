import type { ConsultaProductos, ProductoResumen } from "@/api/catalogo"
import { cliente } from "@/api/cliente"

const BASE = "/admin/catalogo"

export interface CategoriaAdmin {
  idCategoria: number
  nombre: string
  descripcion: string | null
  activa: boolean
  versionEdicion: number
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
  datos: DatosCategoria & { activa: boolean; versionEdicion: number }
) {
  const { data } = await cliente.put<{ categoria: CategoriaAdmin }>(
    `${BASE}/categorias/${idCategoria}`,
    datos
  )
  return data.categoria
}

/** Cambia solo el estado sobre lo vigente: no toca nada más, así que no choca con otra edición. */
export async function cambiarEstadoCategoria(categoria: CategoriaAdmin) {
  const categorias = await listarCategoriasAdmin()
  const { nombre, descripcion, versionEdicion } =
    categorias.find((c) => c.idCategoria === categoria.idCategoria) ?? categoria
  return actualizarCategoria(categoria.idCategoria, {
    nombre,
    descripcion,
    versionEdicion,
    activa: !categoria.activa,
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
  versionEdicion: number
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
  versionEdicion: number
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

export type DatosProductoAdmin = DatosProducto & {
  activo: boolean
  versionEdicion: number
}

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

async function guardarVariante(
  idVariante: number,
  datos: Pick<VarianteAdmin, "precio" | "activa" | "versionEdicion">
) {
  const { data } = await cliente.put<{ producto: ProductoAdmin }>(
    `${BASE}/variantes/${idVariante}`,
    datos
  )
  return data.producto
}

/** Guarda sobre la versión que se vio: si otra persona la cambió, el API lo rechaza. */
export const cambiarPrecioVariante = (
  { idVariante, activa, versionEdicion }: VarianteAdmin,
  precio: number
) => guardarVariante(idVariante, { precio, activa, versionEdicion })

/** Cambia solo el estado sobre lo vigente: no toca nada más, así que no choca con otra edición. */
export async function cambiarEstadoVariante(
  idProducto: number,
  variante: VarianteAdmin
) {
  const { variantes } = await obtenerProductoAdmin(idProducto)
  const { precio, versionEdicion } =
    variantes.find((v) => v.idVariante === variante.idVariante) ?? variante
  return guardarVariante(variante.idVariante, {
    precio,
    versionEdicion,
    activa: !variante.activa,
  })
}
