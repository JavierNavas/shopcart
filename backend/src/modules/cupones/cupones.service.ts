import { consultarPagina } from '../../http/paginacion.js';
import * as repo from './cupones.repository.js';
import type { CuponActualizarBody, CuponBody, CuponesQuery } from './cupones.schemas.js';

function cupon(f: repo.CuponFila) {
  return {
    idCupon: f.IDCupon,
    codigo: f.Codigo,
    descripcion: f.Descripcion,
    tipo: f.Tipo,
    valor: f.Valor,
    vigenteDesde: f.VigenteDesde,
    vigenteHasta: f.VigenteHasta,
    montoMinimo: f.MontoMinimo,
    limiteTotal: f.LimiteTotal,
    limitePorCliente: f.LimitePorCliente,
    usosActuales: f.UsosActuales,
    idCategoria: f.IDCategoria,
    nombreCategoria: f.NombreCategoria,
    activo: f.Activo,
    estado: f.Estado,
    versionEdicion: f.VersionEdicion,
    creadoEn: f.CreadoEn,
  };
}

export const crear = async (idAccion: number, d: CuponBody) => cupon(await repo.crear(idAccion, d));
export const actualizar = async (idAccion: number, idCupon: number, d: CuponActualizarBody) =>
  cupon(await repo.actualizar(idAccion, idCupon, d));
export const obtener = async (idAccion: number, idCupon: number) => cupon(await repo.obtener(idAccion, idCupon));
export const eliminar = async (idAccion: number, idCupon: number) => ({
  accion: (await repo.eliminar(idAccion, idCupon)).Accion,
});

export function listar(idAccion: number, q: CuponesQuery) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.listar(idAccion, {
      texto: q.q || undefined,
      activo: q.activo,
      pagina,
      tamanoPagina,
      ordenarPor: q.sort,
      direccion: q.order,
    });
  return consultarPagina(consulta, q.page, q.pageSize, cupon);
}
