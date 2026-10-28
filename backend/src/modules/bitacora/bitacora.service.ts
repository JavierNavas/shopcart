import { consultarPagina } from '../../http/comunes.js';
import * as repo from './bitacora.repository.js';
import type { BitacoraQuery } from './bitacora.schemas.js';

// IDBitacora e IDEntidad son BIGINT: mssql los entrega como texto para no perder precisión.
const registro = (f: repo.BitacoraFila) => ({
  idBitacora: Number(f.IDBitacora),
  modulo: f.Modulo,
  entidad: f.Entidad,
  idEntidad: Number(f.IDEntidad),
  accion: f.Accion,
  valorAnterior: f.ValorAnterior === null ? null : (JSON.parse(f.ValorAnterior) as unknown),
  valorNuevo: f.ValorNuevo === null ? null : (JSON.parse(f.ValorNuevo) as unknown),
  // null = lo hizo el sistema (por ejemplo, la liberación automática de reservas).
  usuario: f.IDUsuario === null ? null : { idUsuario: f.IDUsuario, nombre: f.NombreUsuario, correo: f.CorreoUsuario, rol: f.RolUsuario },
  fecha: f.Fecha,
});

export function listar(idAccion: number, q: BitacoraQuery) {
  const consulta = (pagina: number, tamanoPagina: number) =>
    repo.listar(idAccion, {
      modulo: q.modulo,
      entidad: q.entidad,
      idEntidad: q.idEntidad,
      idUsuario: q.idUsuario,
      accion: q.accion,
      desde: q.desde,
      hasta: q.hasta,
      pagina,
      tamanoPagina,
    });
  return consultarPagina(consulta, q.page, q.pageSize, registro);
}
