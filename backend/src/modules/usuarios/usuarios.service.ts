import { hashContrasena } from '../auth/auth.service.js';
import type { CodigoRol } from '../../types/express.js';
import * as repo from './usuarios.repository.js';
import type { CrearBody, ListarQuery } from './usuarios.schemas.js';

function aPublico(fila: repo.UsuarioDetalleFila) {
  return {
    idUsuario: fila.IDUsuario,
    correo: fila.Correo,
    nombres: fila.Nombres,
    apellidos: fila.Apellidos,
    telefono: fila.Telefono,
    rol: fila.CodigoRol,
    activo: fila.Activo,
    ...(fila.IntentosFallidos !== undefined && {
      intentosFallidos: fila.IntentosFallidos,
      bloqueadoHasta: fila.BloqueadoHasta ?? null,
    }),
    ultimoAccesoEn: fila.UltimoAccesoEn,
    creadoEn: fila.CreadoEn,
  };
}

export async function crear(idAccion: number, { contrasena, ...datos }: CrearBody) {
  return aPublico(await repo.crearUsuarioInterno(idAccion, { ...datos, hashContrasena: await hashContrasena(contrasena) }));
}

export async function listar(idAccion: number, q: ListarQuery) {
  const filas = await repo.listar(idAccion, {
    busqueda: q.busqueda || undefined,
    rol: q.rol,
    activo: q.activo,
    pagina: q.page,
    tamanoPagina: q.pageSize,
    ordenarPor: q.sort,
    direccion: q.order === 'asc' ? 'ASC' : 'DESC',
  });
  return {
    items: filas.map(aPublico),
    page: q.page,
    pageSize: q.pageSize,
    total: filas[0]?.TotalFilas ?? 0,
  };
}

export const obtener = async (idAccion: number, id: number) => aPublico(await repo.obtener(idAccion, id));

export const cambiarEstado = async (idAccion: number, id: number, activo: boolean) =>
  aPublico(await repo.cambiarEstado(idAccion, id, activo));

export const cambiarRol = async (idAccion: number, id: number, rol: CodigoRol) =>
  aPublico(await repo.cambiarRol(idAccion, id, rol));
