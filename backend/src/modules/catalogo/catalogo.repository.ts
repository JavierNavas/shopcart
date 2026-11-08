import sql from 'mssql';
import { execSp, execSpFila } from '../../db/execSp.js';

// Una función por stored procedure de catálogo (024_SP_Catalogo.sql).

export interface CategoriaFila {
  IDCategoria: number;
  Nombre: string;
  Descripcion: string | null;
  Activa: boolean;
  CreadoEn: Date;
  VersionEdicion: number;
  CantidadProductos: number;
  CantidadProductosActivos: number;
}

/** Fila de FU_Catalogo_DetalleProducto: imágenes y variantes vienen como JSON. */
export interface DetalleFila {
  IDProducto: number;
  IDCategoria: number;
  NombreCategoria: string;
  Nombre: string;
  Descripcion: string | null;
  Activo: boolean;
  CreadoEn: Date;
  ActualizadoEn: Date;
  VersionEdicion: number;
  Imagenes: string | null;
  Variantes: string | null;
}

export interface BusquedaFila {
  IDProducto: number;
  Nombre: string;
  Descripcion: string | null;
  IDCategoria: number;
  NombreCategoria: string;
  PrecioDesde: number;
  PrecioHasta: number;
  ExistenciaDisponible: number;
  Disponible: boolean;
  ImagenUrl: string | null;
  Activo: boolean;
  CreadoEn: Date;
  TotalFilas: number;
}

const accion = (idUsuarioAccion: number) => ({ IDUsuarioAccion: { type: sql.Int, value: idUsuarioAccion } });
const json = (valor: unknown) => ({
  type: sql.NVarChar(sql.MAX),
  value: valor === undefined ? null : JSON.stringify(valor),
});

export const crearCategoria = (idAccion: number, nombre: string, descripcion: string | null) =>
  execSpFila<CategoriaFila>('dbo.SP_Catalogo_CrearCategoria', {
    ...accion(idAccion),
    Nombre: { type: sql.NVarChar(100), value: nombre },
    Descripcion: { type: sql.NVarChar(500), value: descripcion },
  });

export const actualizarCategoria = (
  idAccion: number,
  idCategoria: number,
  datos: { nombre: string; descripcion: string | null; activa: boolean; versionEdicion: number },
) =>
  execSpFila<CategoriaFila>('dbo.SP_Catalogo_ActualizarCategoria', {
    ...accion(idAccion),
    IDCategoria: { type: sql.Int, value: idCategoria },
    Nombre: { type: sql.NVarChar(100), value: datos.nombre },
    Descripcion: { type: sql.NVarChar(500), value: datos.descripcion },
    Activa: { type: sql.Bit, value: datos.activa },
    VersionEdicion: { type: sql.Int, value: datos.versionEdicion },
  });

export async function eliminarCategoria(idAccion: number, idCategoria: number): Promise<void> {
  await execSp('dbo.SP_Catalogo_EliminarCategoria', {
    ...accion(idAccion),
    IDCategoria: { type: sql.Int, value: idCategoria },
  });
}

export const listarCategorias = (incluirInactivas: boolean) =>
  execSp<CategoriaFila>('dbo.SP_Catalogo_ListarCategorias', {
    IncluirInactivas: { type: sql.Bit, value: incluirInactivas },
  });

export const crearProducto = (
  idAccion: number,
  datos: { idCategoria: number; nombre: string; descripcion: string | null; imagenes?: string[]; variantes: unknown[] },
) =>
  execSpFila<DetalleFila>('dbo.SP_Catalogo_CrearProducto', {
    ...accion(idAccion),
    IDCategoria: { type: sql.Int, value: datos.idCategoria },
    Nombre: { type: sql.NVarChar(150), value: datos.nombre },
    Descripcion: { type: sql.NVarChar(2000), value: datos.descripcion },
    Imagenes: json(datos.imagenes),
    Variantes: json(datos.variantes),
  });

export const actualizarProducto = (
  idAccion: number,
  idProducto: number,
  datos: {
    idCategoria: number;
    nombre: string;
    descripcion: string | null;
    activo: boolean;
    imagenes?: string[];
    versionEdicion: number;
  },
) =>
  execSpFila<DetalleFila>('dbo.SP_Catalogo_ActualizarProducto', {
    ...accion(idAccion),
    IDProducto: { type: sql.Int, value: idProducto },
    IDCategoria: { type: sql.Int, value: datos.idCategoria },
    Nombre: { type: sql.NVarChar(150), value: datos.nombre },
    Descripcion: { type: sql.NVarChar(2000), value: datos.descripcion },
    Activo: { type: sql.Bit, value: datos.activo },
    Imagenes: json(datos.imagenes),
    VersionEdicion: { type: sql.Int, value: datos.versionEdicion },
  });

export const eliminarProducto = (idAccion: number, idProducto: number) =>
  execSpFila<{ Accion: 'ELIMINADO' | 'DESACTIVADO' }>('dbo.SP_Catalogo_EliminarProducto', {
    ...accion(idAccion),
    IDProducto: { type: sql.Int, value: idProducto },
  });

export const agregarVariante = (idAccion: number, idProducto: number, variante: unknown) =>
  execSpFila<DetalleFila>('dbo.SP_Catalogo_AgregarVariante', {
    ...accion(idAccion),
    IDProducto: { type: sql.Int, value: idProducto },
    Variante: json(variante),
  });

export const actualizarVariante = (
  idAccion: number,
  idVariante: number,
  datos: { precio: number; activa: boolean; versionEdicion: number },
) =>
  execSpFila<DetalleFila>('dbo.SP_Catalogo_ActualizarVariante', {
    ...accion(idAccion),
    IDVariante: { type: sql.Int, value: idVariante },
    Precio: { type: sql.Decimal(18, 2), value: datos.precio },
    Activa: { type: sql.Bit, value: datos.activa },
    VersionEdicion: { type: sql.Int, value: datos.versionEdicion },
  });

export const obtenerProducto = (idProducto: number, publico: boolean) =>
  execSpFila<DetalleFila>('dbo.SP_Catalogo_ObtenerProducto', {
    IDProducto: { type: sql.Int, value: idProducto },
    Publico: { type: sql.Bit, value: publico },
  });

export const buscarProductos = (filtros: {
  texto?: string;
  idCategoria?: number;
  precioMin?: number;
  precioMax?: number;
  soloDisponibles: boolean;
  incluirInactivos: boolean;
  pagina: number;
  tamanoPagina: number;
  ordenarPor: string;
  direccion: 'ASC' | 'DESC';
}) =>
  execSp<BusquedaFila>('dbo.SP_Catalogo_BuscarProductos', {
    Texto: { type: sql.NVarChar(100), value: filtros.texto ?? null },
    IDCategoria: { type: sql.Int, value: filtros.idCategoria ?? null },
    PrecioMin: { type: sql.Decimal(18, 2), value: filtros.precioMin ?? null },
    PrecioMax: { type: sql.Decimal(18, 2), value: filtros.precioMax ?? null },
    SoloDisponibles: { type: sql.Bit, value: filtros.soloDisponibles },
    IncluirInactivos: { type: sql.Bit, value: filtros.incluirInactivos },
    Pagina: { type: sql.Int, value: filtros.pagina },
    TamanoPagina: { type: sql.Int, value: filtros.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: filtros.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: filtros.direccion },
  });
