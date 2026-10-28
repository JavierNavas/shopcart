import * as repo from './direcciones.repository.js';
import type { DireccionBody } from './direcciones.schemas.js';

/** Misma forma para la dirección guardada y para la que viene dentro de un checkout o un pedido. */
export function direccion(f: Omit<repo.DireccionFila, 'IDDireccion'> & { IDDireccion?: number }) {
  return {
    ...(f.IDDireccion === undefined ? {} : { idDireccion: f.IDDireccion }),
    nombreRecibe: f.NombreRecibe,
    linea1: f.Linea1,
    linea2: f.Linea2 ?? null,
    zona: f.Zona ?? null,
    municipio: f.Municipio,
    departamento: f.Departamento,
    telefono: f.Telefono,
    referencias: f.Referencias ?? null,
  };
}

export const listar = async (idUsuario: number) => ({ items: (await repo.listar(idUsuario)).map(direccion) });
export const crear = async (idUsuario: number, d: DireccionBody) => direccion(await repo.crear(idUsuario, d));
export const actualizar = async (idUsuario: number, idDireccion: number, d: DireccionBody) =>
  direccion(await repo.actualizar(idUsuario, idDireccion, d));
export const eliminar = async (idUsuario: number, idDireccion: number) => {
  await repo.eliminar(idUsuario, idDireccion);
};
