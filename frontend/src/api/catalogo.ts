import { cliente } from "@/api/cliente"

export interface Categoria {
  idCategoria: number
  nombre: string
  descripcion: string | null
  cantidadProductos: number
}

export interface ProductoResumen {
  idProducto: number
  nombre: string
  descripcion: string | null
  idCategoria: number
  categoria: string
  precioDesde: number
  precioHasta: number
  existenciaDisponible: number
  disponible: boolean
  imagenUrl: string | null
  creadoEn: string
}

export interface Variante {
  idVariante: number
  sku: string
  precio: number
  atributos: Record<string, string>
  existenciaDisponible: number
  disponible: boolean
}

export interface Producto {
  idProducto: number
  idCategoria: number
  categoria: string
  nombre: string
  descripcion: string | null
  imagenes: string[]
  variantes: Variante[]
}

export interface ConsultaProductos {
  q?: string
  categoria?: number
  precioMin?: number
  precioMax?: number
  disponibles?: boolean
  page: number
  pageSize: number
  /** Sin orden, el API aplica el inicial del listado. */
  sort?: "nombre" | "precio" | "recientes"
  order?: "asc" | "desc"
}

export interface PaginaProductos {
  items: ProductoResumen[]
  page: number
  pageSize: number
  total: number
}

export async function listarCategorias(): Promise<Categoria[]> {
  const { data } = await cliente.get<{ items: Categoria[] }>(
    "/catalogo/categorias"
  )
  return data.items
}

export async function listarProductos(
  consulta: ConsultaProductos
): Promise<PaginaProductos> {
  const { data } = await cliente.get<PaginaProductos>("/catalogo/productos", {
    params: consulta,
  })
  return data
}

export async function obtenerProducto(idProducto: number): Promise<Producto> {
  const { data } = await cliente.get<{ producto: Producto }>(
    `/catalogo/productos/${idProducto}`
  )
  return data.producto
}
