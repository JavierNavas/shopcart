import { consultarPagina } from '../../http/paginacion.js';
import * as repo from './reportes.repository.js';
import type { CarritosQuery, PeriodoQuery, TopProductosQuery, VentasQuery } from './reportes.schemas.js';

/** Un DATE llega como medianoche UTC: se devuelve como el día (`YYYY-MM-DD`) que representa. */
const dia = (fecha: Date) => fecha.toISOString().slice(0, 10);

export async function resumen(idAccion: number, q: PeriodoQuery) {
  const f = await repo.resumen(idAccion, q.desde, q.hasta);
  return {
    desde: dia(f.Desde),
    hasta: dia(f.Hasta),
    pedidos: f.Pedidos,
    ventasBrutas: f.VentasBrutas,
    devoluciones: f.Devoluciones,
    ventasNetas: f.VentasNetas,
    ticketPromedio: f.TicketPromedio,
    unidadesVendidas: f.UnidadesVendidas,
    pedidosCancelados: f.PedidosCancelados,
    carritosAbandonados: f.CarritosAbandonados,
  };
}

export async function ventas(idAccion: number, q: VentasQuery) {
  const filas = await repo.ventas(idAccion, q.agrupacion, q.desde, q.hasta);
  return {
    agrupacion: q.agrupacion,
    items: filas.map((f) => ({
      periodo: dia(f.Periodo),
      pedidos: f.Pedidos,
      ventasBrutas: f.VentasBrutas,
      devoluciones: f.Devoluciones,
      ventasNetas: f.VentasNetas,
      ticketPromedio: f.TicketPromedio,
    })),
  };
}

export async function ventasPorCategoria(idAccion: number, q: PeriodoQuery) {
  const filas = await repo.ventasPorCategoria(idAccion, q.desde, q.hasta);
  return {
    items: filas.map((f) => ({
      idCategoria: f.IDCategoria,
      categoria: f.Categoria,
      pedidos: f.Pedidos,
      unidades: f.Unidades,
      ventas: f.Ventas,
      porcentaje: f.Porcentaje,
    })),
  };
}

export async function topProductos(idAccion: number, q: TopProductosQuery) {
  const filas = await repo.topProductos(idAccion, q.limite, q.desde, q.hasta);
  return {
    items: filas.map((f) => ({
      idProducto: f.IDProducto,
      producto: f.Producto,
      categoria: f.Categoria,
      pedidos: f.Pedidos,
      unidades: f.Unidades,
      ventas: f.Ventas,
    })),
  };
}

const carrito = (f: repo.CarritoFila) => ({
  idCarrito: f.IDCarrito,
  // null = carrito de invitado.
  cliente: f.IDCliente === null ? null : { idUsuario: f.IDCliente, nombre: f.NombreCliente, correo: f.CorreoCliente },
  ultimaActividadEn: f.UltimaActividadEn,
  horasSinActividad: f.HorasSinActividad,
  cantidadArticulos: f.CantidadArticulos,
  subtotal: f.Subtotal,
});

export function carritosAbandonados(idAccion: number, q: CarritosQuery) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.carritosAbandonados(idAccion, {
      horas: q.horas,
      desde: q.desde,
      hasta: q.hasta,
      pagina,
      tamanoPagina,
      ordenarPor: q.sort,
      direccion: q.order,
    });
  return consultarPagina(consulta, q.page, q.pageSize, carrito);
}
