import { atributosComoObjeto, leerLista } from '../../db/json.js';
import { consultarPagina, direccionSql } from '../../http/paginacion.js';
import * as repo from './catalogo.repository.js';
import type {
  BusquedaQuery,
  CategoriaActualizarBody,
  CategoriaBody,
  ProductoActualizarBody,
  VarianteActualizarBody,
  ProductoBody,
  VarianteBody,
} from './catalogo.schemas.js';

// Traduce las filas de la BD al formato del API. La tienda (vista pública) nunca recibe la
// existencia física ni la reservada, solo la disponible.

interface VarianteJson {
  IDVariante: number;
  SKU: string;
  Precio: number;
  VersionEdicion: number;
  Activa: boolean;
  ExistenciaFisica: number;
  ExistenciaReservada: number;
  ExistenciaDisponible: number;
  Atributos?: { Atributo: string; Valor: string }[];
}

const atributos = (v: VarianteJson) => atributosComoObjeto(v.Atributos);

function categoriaPublica(fila: repo.CategoriaFila) {
  return {
    idCategoria: fila.IDCategoria,
    nombre: fila.Nombre,
    descripcion: fila.Descripcion,
    cantidadProductos: fila.CantidadProductosActivos,
  };
}

function categoria(fila: repo.CategoriaFila) {
  return {
    ...categoriaPublica(fila),
    activa: fila.Activa,
    versionEdicion: fila.VersionEdicion,
    cantidadProductos: fila.CantidadProductos,
    cantidadProductosActivos: fila.CantidadProductosActivos,
    creadoEn: fila.CreadoEn,
  };
}

function productoBase(fila: repo.DetalleFila) {
  return {
    idProducto: fila.IDProducto,
    idCategoria: fila.IDCategoria,
    categoria: fila.NombreCategoria,
    nombre: fila.Nombre,
    descripcion: fila.Descripcion,
    imagenes: leerLista<{ Url: string }>(fila.Imagenes).map((i) => i.Url),
  };
}

function productoAdmin(fila: repo.DetalleFila) {
  return {
    ...productoBase(fila),
    activo: fila.Activo,
    versionEdicion: fila.VersionEdicion,
    creadoEn: fila.CreadoEn,
    actualizadoEn: fila.ActualizadoEn,
    variantes: leerLista<VarianteJson>(fila.Variantes).map((v) => ({
      idVariante: v.IDVariante,
      sku: v.SKU,
      precio: v.Precio,
      activa: v.Activa,
      versionEdicion: v.VersionEdicion,
      atributos: atributos(v),
      existenciaFisica: v.ExistenciaFisica,
      existenciaReservada: v.ExistenciaReservada,
      existenciaDisponible: v.ExistenciaDisponible,
    })),
  };
}

function productoPublico(fila: repo.DetalleFila) {
  return {
    ...productoBase(fila),
    variantes: leerLista<VarianteJson>(fila.Variantes).map((v) => ({
      idVariante: v.IDVariante,
      sku: v.SKU,
      precio: v.Precio,
      atributos: atributos(v),
      existenciaDisponible: Math.max(v.ExistenciaDisponible, 0),
      disponible: v.ExistenciaDisponible > 0,
    })),
  };
}

// ---- Tienda ----

export async function buscar(q: BusquedaQuery, incluirInactivos = false) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.buscarProductos({
      texto: q.q || undefined,
      idCategoria: q.categoria,
      precioMin: q.precioMin,
      precioMax: q.precioMax,
      soloDisponibles: q.disponibles,
      incluirInactivos,
      pagina,
      tamanoPagina,
      ordenarPor: q.sort,
      direccion: direccionSql(q.order),
    });
  return consultarPagina(consulta, q.page, q.pageSize, (f) => ({
    idProducto: f.IDProducto,
    nombre: f.Nombre,
    descripcion: f.Descripcion,
    idCategoria: f.IDCategoria,
    categoria: f.NombreCategoria,
    precioDesde: f.PrecioDesde,
    precioHasta: f.PrecioHasta,
    existenciaDisponible: Math.max(f.ExistenciaDisponible, 0),
    disponible: f.Disponible,
    imagenUrl: f.ImagenUrl,
    ...(incluirInactivos && { activo: f.Activo }),
    creadoEn: f.CreadoEn,
  }));
}

export const detallePublico = async (idProducto: number) =>
  productoPublico(await repo.obtenerProducto(idProducto, true));
export const categoriasPublicas = async () => (await repo.listarCategorias(false)).map(categoriaPublica);

// ---- Administración ----

export const detalleAdmin = async (idProducto: number) => productoAdmin(await repo.obtenerProducto(idProducto, false));
export const todasLasCategorias = async () => (await repo.listarCategorias(true)).map(categoria);

export const crearCategoria = async (idAccion: number, datos: CategoriaBody) =>
  categoria(await repo.crearCategoria(idAccion, datos.nombre, datos.descripcion ?? null));

export const actualizarCategoria = async (idAccion: number, idCategoria: number, datos: CategoriaActualizarBody) =>
  categoria(
    await repo.actualizarCategoria(idAccion, idCategoria, { ...datos, descripcion: datos.descripcion ?? null }),
  );

export const eliminarCategoria = (idAccion: number, idCategoria: number) =>
  repo.eliminarCategoria(idAccion, idCategoria);

export const crearProducto = async (idAccion: number, datos: ProductoBody) =>
  productoAdmin(await repo.crearProducto(idAccion, { ...datos, descripcion: datos.descripcion ?? null }));

export const actualizarProducto = async (idAccion: number, idProducto: number, datos: ProductoActualizarBody) =>
  productoAdmin(
    await repo.actualizarProducto(idAccion, idProducto, { ...datos, descripcion: datos.descripcion ?? null }),
  );

export const eliminarProducto = async (idAccion: number, idProducto: number) => ({
  accion: (await repo.eliminarProducto(idAccion, idProducto)).Accion,
});

export const agregarVariante = async (idAccion: number, idProducto: number, variante: VarianteBody) =>
  productoAdmin(await repo.agregarVariante(idAccion, idProducto, variante));

export const actualizarVariante = async (idAccion: number, idVariante: number, datos: VarianteActualizarBody) =>
  productoAdmin(await repo.actualizarVariante(idAccion, idVariante, datos));
