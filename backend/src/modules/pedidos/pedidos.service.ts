import { leerLista, leerObjeto } from '../../db/json.js';
import { consultarPagina } from '../../http/paginacion.js';
import type { DireccionFila } from '../direcciones/direcciones.repository.js';
import { direccion } from '../direcciones/direcciones.service.js';
import * as repo from './pedidos.repository.js';
import type { CambiarEstadoBody, DevolucionBody, PedidosQuery } from './pedidos.schemas.js';

interface LineaJson {
  IDPedidoDetalle: number;
  IDVariante: number;
  SKU: string;
  NombreProducto: string;
  DescripcionVariante: string;
  Cantidad: number;
  PrecioUnitario: number;
  DescuentoLinea: number;
  TotalLinea: number;
  CantidadDevuelta: number;
}
interface HistorialJson {
  EstadoAnterior: string | null;
  EstadoNuevo: string;
  IDUsuario: number | null;
  NombreUsuario: string | null;
  RolUsuario: string | null;
  Comentario: string | null;
  Fecha: string;
}
interface DevolucionJson {
  IDDevolucion: number;
  Motivo: string;
  MontoReintegro: number;
  IDUsuario: number;
  CreadoEn: string;
  Lineas: { IDPedidoDetalle: number; Cantidad: number; MontoReintegro: number }[];
}

/** Pedido tal como lo congeló la compra (lo devuelven el pago y el detalle). */
export function pedido(f: repo.PedidoFila) {
  return {
    idPedido: f.IDPedido,
    numeroPedido: f.NumeroPedido,
    estado: f.Estado,
    creadoEn: f.CreadoEn,
    cupon: f.CodigoCupon,
    direccion: direccion(leerObjeto<DireccionFila>(f.Direccion)),
    lineas: leerLista<LineaJson>(f.Lineas).map((l) => ({
      idPedidoDetalle: l.IDPedidoDetalle,
      idVariante: l.IDVariante,
      sku: l.SKU,
      nombreProducto: l.NombreProducto,
      descripcionVariante: l.DescripcionVariante,
      cantidad: l.Cantidad,
      precioUnitario: l.PrecioUnitario,
      descuentoLinea: l.DescuentoLinea,
      totalLinea: l.TotalLinea,
      cantidadDevuelta: l.CantidadDevuelta,
    })),
    resumen: { subtotal: f.Subtotal, descuento: f.Descuento, costoEnvio: f.CostoEnvio, total: f.Total, iva: f.IVA },
  };
}

function detalle(f: repo.PedidoDetalleFila) {
  const cliente = leerObjeto<{ IDUsuario: number; Nombre: string; Correo: string }>(f.Cliente);
  return {
    ...pedido(f),
    cliente: { idUsuario: cliente.IDUsuario, nombre: cliente.Nombre, correo: cliente.Correo },
    // usuario null = lo hizo el sistema (por ejemplo, el pago aprobado).
    historial: leerLista<HistorialJson>(f.Historial).map((h) => ({
      estadoAnterior: h.EstadoAnterior,
      estadoNuevo: h.EstadoNuevo,
      usuario: h.IDUsuario === null ? null : { idUsuario: h.IDUsuario, nombre: h.NombreUsuario, rol: h.RolUsuario },
      comentario: h.Comentario,
      fecha: h.Fecha,
    })),
    devoluciones: leerLista<DevolucionJson>(f.Devoluciones).map((d) => ({
      idDevolucion: d.IDDevolucion,
      motivo: d.Motivo,
      montoReintegro: d.MontoReintegro,
      idUsuario: d.IDUsuario,
      creadoEn: d.CreadoEn,
      lineas: d.Lineas.map((l) => ({
        idPedidoDetalle: l.IDPedidoDetalle,
        cantidad: l.Cantidad,
        montoReintegro: l.MontoReintegro,
      })),
    })),
  };
}

const itemLista = (f: repo.PedidoListaFila) => ({
  idPedido: f.IDPedido,
  numeroPedido: f.NumeroPedido,
  estado: f.Estado,
  total: f.Total,
  cantidadArticulos: f.CantidadArticulos,
  creadoEn: f.CreadoEn,
  cliente: { idUsuario: f.IDCliente, nombre: f.NombreCliente, correo: f.CorreoCliente },
});

export function listar(idAccion: number, q: PedidosQuery) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.listar(idAccion, {
      estado: q.estado,
      idCliente: q.idCliente,
      desde: q.desde,
      hasta: q.hasta,
      pagina,
      tamanoPagina,
      ordenarPor: q.sort,
      direccion: q.order,
    });
  return consultarPagina(consulta, q.page, q.pageSize, itemLista);
}

export const obtener = async (idAccion: number, idPedido: number) => detalle(await repo.obtener(idAccion, idPedido));
export const cambiarEstado = async (idAccion: number, idPedido: number, d: CambiarEstadoBody) =>
  detalle(await repo.cambiarEstado(idAccion, idPedido, d));
export const registrarDevolucion = async (idAccion: number, idPedido: number, d: DevolucionBody) =>
  detalle(await repo.registrarDevolucion(idAccion, idPedido, d));
