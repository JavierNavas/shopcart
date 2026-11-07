import { consultarPagina } from '../../http/paginacion.js';
import * as repo from './inventario.repository.js';
import type { AjusteBody, EntradaBody, ExistenciasQuery } from './inventario.schemas.js';

function existencia(fila: repo.ExistenciaFila) {
  return {
    idVariante: fila.IDVariante,
    ...(fila.IDProducto !== undefined && {
      idProducto: fila.IDProducto,
      producto: fila.NombreProducto,
      activa: fila.Activa,
      productoActivo: fila.ProductoActivo,
    }),
    sku: fila.SKU,
    existenciaFisica: fila.ExistenciaFisica,
    existenciaReservada: fila.ExistenciaReservada,
    existenciaDisponible: fila.ExistenciaDisponible,
  };
}

export const registrarEntrada = async (idAccion: number, idVariante: number, { cantidad, motivo }: EntradaBody) =>
  existencia(await repo.registrarEntrada(idAccion, idVariante, cantidad, motivo || null));

export const ajustar = async (idAccion: number, idVariante: number, { cantidad, motivo }: AjusteBody) =>
  existencia(await repo.ajustarExistencia(idAccion, idVariante, cantidad, motivo));

export async function kardex(idAccion: number, idVariante: number, page: number, pageSize: number) {
  const consulta = (pagina: number, tamano: number) => repo.listarKardex(idAccion, idVariante, pagina, tamano);
  return consultarPagina(consulta, page, pageSize, (k) => ({
    idKardex: k.IDKardex,
    fecha: k.Fecha,
    tipo: k.CodigoTipo,
    nombreTipo: k.NombreTipo,
    cantidad: k.Cantidad,
    existenciaAnterior: k.ExistenciaAnterior,
    existenciaResultante: k.ExistenciaResultante,
    motivo: k.Motivo,
    idUsuario: k.IDUsuario,
    usuario: k.CorreoUsuario,
    idPedido: k.IDPedido,
    idDevolucion: k.IDDevolucion,
  }));
}

export async function existencias(idAccion: number, q: ExistenciasQuery) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.listarExistencias(idAccion, {
      busqueda: q.busqueda || undefined,
      soloAgotados: q.soloAgotados,
      idVariante: q.idVariante,
      pagina,
      tamanoPagina,
      ordenarPor: q.sort,
      direccion: q.order,
    });
  return consultarPagina(consulta, q.page, q.pageSize, existencia);
}

export async function verificar(idAccion: number) {
  const diferencias = (await repo.verificarKardex(idAccion)).map((d) => ({
    idVariante: d.IDVariante,
    sku: d.SKU,
    existenciaFisica: d.ExistenciaFisica,
    sumaKardex: d.SumaKardex,
  }));
  return { cuadra: diferencias.length === 0, diferencias };
}
