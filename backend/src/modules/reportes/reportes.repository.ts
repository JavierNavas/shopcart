import sql from 'mssql';
import { execSp, execSpFila, type Parametros } from '../../db/execSp.js';

// Una función por stored procedure de reportes (030_SP_Reportes.sql).

export interface ResumenFila {
  Desde: Date;
  Hasta: Date;
  Pedidos: number;
  VentasBrutas: number;
  Devoluciones: number;
  VentasNetas: number;
  TicketPromedio: number;
  UnidadesVendidas: number;
  PedidosCancelados: number;
  CarritosAbandonados: number;
}

export interface VentasFila {
  Periodo: Date;
  Pedidos: number;
  VentasBrutas: number;
  Devoluciones: number;
  VentasNetas: number;
  TicketPromedio: number;
}

export interface CategoriaFila {
  IDCategoria: number;
  Categoria: string;
  Pedidos: number;
  Unidades: number;
  Ventas: number;
  Porcentaje: number;
}

export interface ProductoFila {
  IDProducto: number;
  Producto: string;
  Categoria: string;
  Pedidos: number;
  Unidades: number;
  Ventas: number;
}

export interface CarritoFila {
  IDCarrito: number;
  IDCliente: number | null;
  NombreCliente: string | null;
  CorreoCliente: string | null;
  UltimaActividadEn: Date;
  HorasSinActividad: number;
  CantidadArticulos: number;
  Subtotal: number;
  TotalFilas: number;
}

const periodo = (idAccion: number, desde?: Date, hasta?: Date): Parametros => ({
  IDUsuarioAccion: { type: sql.Int, value: idAccion },
  Desde: { type: sql.Date, value: desde ?? null },
  Hasta: { type: sql.Date, value: hasta ?? null },
});

export const resumen = (idAccion: number, desde?: Date, hasta?: Date) =>
  execSpFila<ResumenFila>('dbo.SP_Reportes_Resumen', periodo(idAccion, desde, hasta));

export const ventas = (idAccion: number, agrupacion: string, desde?: Date, hasta?: Date) =>
  execSp<VentasFila>('dbo.SP_Reportes_Ventas', {
    ...periodo(idAccion, desde, hasta),
    Agrupacion: { type: sql.VarChar(10), value: agrupacion },
  });

export const ventasPorCategoria = (idAccion: number, desde?: Date, hasta?: Date) =>
  execSp<CategoriaFila>('dbo.SP_Reportes_VentasPorCategoria', periodo(idAccion, desde, hasta));

export const topProductos = (idAccion: number, limite: number | undefined, desde?: Date, hasta?: Date) =>
  execSp<ProductoFila>('dbo.SP_Reportes_TopProductos', {
    ...periodo(idAccion, desde, hasta),
    Limite: { type: sql.Int, value: limite ?? null },
  });

export const carritosAbandonados = (
  idAccion: number,
  f: {
    horas?: number;
    desde?: Date;
    hasta?: Date;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: string;
  },
) =>
  execSp<CarritoFila>('dbo.SP_Reportes_CarritosAbandonados', {
    ...periodo(idAccion, f.desde, f.hasta),
    Horas: { type: sql.Int, value: f.horas ?? null },
    Pagina: { type: sql.Int, value: f.pagina },
    TamanoPagina: { type: sql.Int, value: f.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: f.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: f.direccion },
  });
