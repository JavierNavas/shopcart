import sql from 'mssql';
import { execSp, execSpFila, type Parametros } from '../../db/execSp.js';
import type { CambiarEstadoBody, DevolucionBody } from './pedidos.schemas.js';

// Una función por stored procedure de pedidos (029_SP_Pedidos.sql).

/** Fila de FU_Pedidos_Resumen: dirección y líneas vienen como JSON. */
export interface PedidoFila {
  IDPedido: number;
  NumeroPedido: string;
  Estado: string;
  Subtotal: number;
  Descuento: number;
  CostoEnvio: number;
  Total: number;
  IVA: number;
  CodigoCupon: string | null;
  CreadoEn: Date;
  Direccion: string;
  Lineas: string;
}

/** Fila de FU_Pedidos_Detalle: además cliente, historial y devoluciones en JSON. */
export interface PedidoDetalleFila extends PedidoFila {
  Cliente: string;
  Historial: string;
  Devoluciones: string | null;
}

export interface PedidoListaFila {
  IDPedido: number;
  NumeroPedido: string;
  Estado: string;
  Total: number;
  CantidadArticulos: number;
  CreadoEn: Date;
  IDCliente: number;
  NombreCliente: string;
  CorreoCliente: string;
  TotalFilas: number;
}

const accion = (idAccion: number, idPedido: number): Parametros => ({
  IDUsuarioAccion: { type: sql.Int, value: idAccion },
  IDPedido: { type: sql.Int, value: idPedido },
});

export const listar = (
  idAccion: number,
  f: {
    estado?: string;
    idCliente?: number;
    desde?: Date;
    hasta?: Date;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: string;
  },
) =>
  execSp<PedidoListaFila>('dbo.SP_Pedidos_Listar', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Estado: { type: sql.VarChar(20), value: f.estado ?? null },
    IDCliente: { type: sql.Int, value: f.idCliente ?? null },
    Desde: { type: sql.DateTime2(3), value: f.desde ?? null },
    Hasta: { type: sql.DateTime2(3), value: f.hasta ?? null },
    Pagina: { type: sql.Int, value: f.pagina },
    TamanoPagina: { type: sql.Int, value: f.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: f.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: f.direccion },
  });

export const obtener = (idAccion: number, idPedido: number) =>
  execSpFila<PedidoDetalleFila>('dbo.SP_Pedidos_Obtener', accion(idAccion, idPedido));

export const cambiarEstado = (idAccion: number, idPedido: number, d: CambiarEstadoBody) =>
  execSpFila<PedidoDetalleFila>('dbo.SP_Pedidos_CambiarEstado', {
    ...accion(idAccion, idPedido),
    Estado: { type: sql.VarChar(20), value: d.estado },
    Comentario: { type: sql.NVarChar(250), value: d.comentario ?? null },
  });

export const registrarDevolucion = (idAccion: number, idPedido: number, d: DevolucionBody) =>
  execSpFila<PedidoDetalleFila>('dbo.SP_Pedidos_RegistrarDevolucion', {
    ...accion(idAccion, idPedido),
    Motivo: { type: sql.NVarChar(250), value: d.motivo },
    Lineas: {
      type: sql.NVarChar(sql.MAX),
      value: JSON.stringify(d.lineas.map((l) => ({ IDPedidoDetalle: l.idPedidoDetalle, Cantidad: l.cantidad }))),
    },
  });
