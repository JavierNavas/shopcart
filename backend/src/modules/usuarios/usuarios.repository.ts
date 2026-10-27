import sql from 'mssql';
import { execSp, execSpUno } from '../../db/execSp.js';
import type { CodigoRol } from '../../types/express.js';

export interface UsuarioDetalleFila {
  IDUsuario: number;
  Correo: string;
  Nombres: string;
  Apellidos: string;
  Telefono: string | null;
  CodigoRol: CodigoRol;
  Activo: boolean;
  IntentosFallidos?: number;
  BloqueadoHasta?: Date | null;
  UltimoAccesoEn: Date | null;
  CreadoEn: Date;
}

function obligatorio<T>(fila: T | undefined, sp: string): T {
  if (!fila) throw new Error(`${sp} no devolvió resultado`);
  return fila;
}

const accion = (idUsuarioAccion: number) => ({ IDUsuarioAccion: { type: sql.Int, value: idUsuarioAccion } });

export async function crearUsuarioInterno(
  idUsuarioAccion: number,
  datos: { correo: string; hashContrasena: string; nombres: string; apellidos: string; rol: CodigoRol },
): Promise<UsuarioDetalleFila> {
  const fila = await execSpUno<UsuarioDetalleFila>('dbo.SP_Usuarios_CrearUsuarioInterno', {
    ...accion(idUsuarioAccion),
    Correo: { type: sql.NVarChar(254), value: datos.correo },
    HashContrasena: { type: sql.VarChar(255), value: datos.hashContrasena },
    Nombres: { type: sql.NVarChar(100), value: datos.nombres },
    Apellidos: { type: sql.NVarChar(100), value: datos.apellidos },
    CodigoRol: { type: sql.VarChar(20), value: datos.rol },
  });
  return obligatorio(fila, 'SP_Usuarios_CrearUsuarioInterno');
}

export async function cambiarEstado(idUsuarioAccion: number, idUsuario: number, activo: boolean) {
  const fila = await execSpUno<UsuarioDetalleFila>('dbo.SP_Usuarios_CambiarEstado', {
    ...accion(idUsuarioAccion),
    IDUsuario: { type: sql.Int, value: idUsuario },
    Activo: { type: sql.Bit, value: activo },
  });
  return obligatorio(fila, 'SP_Usuarios_CambiarEstado');
}

export async function cambiarRol(idUsuarioAccion: number, idUsuario: number, rol: CodigoRol) {
  const fila = await execSpUno<UsuarioDetalleFila>('dbo.SP_Usuarios_CambiarRol', {
    ...accion(idUsuarioAccion),
    IDUsuario: { type: sql.Int, value: idUsuario },
    CodigoRol: { type: sql.VarChar(20), value: rol },
  });
  return obligatorio(fila, 'SP_Usuarios_CambiarRol');
}

export async function obtener(idUsuarioAccion: number, idUsuario: number) {
  const fila = await execSpUno<UsuarioDetalleFila>('dbo.SP_Usuarios_Obtener', {
    ...accion(idUsuarioAccion),
    IDUsuario: { type: sql.Int, value: idUsuario },
  });
  return obligatorio(fila, 'SP_Usuarios_Obtener');
}

export function listar(
  idUsuarioAccion: number,
  filtros: {
    busqueda?: string;
    rol?: CodigoRol;
    activo?: boolean;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: 'ASC' | 'DESC';
  },
): Promise<(UsuarioDetalleFila & { TotalFilas: number })[]> {
  return execSp('dbo.SP_Usuarios_Listar', {
    ...accion(idUsuarioAccion),
    Busqueda: { type: sql.NVarChar(100), value: filtros.busqueda ?? null },
    CodigoRol: { type: sql.VarChar(20), value: filtros.rol ?? null },
    Activo: { type: sql.Bit, value: filtros.activo ?? null },
    Pagina: { type: sql.Int, value: filtros.pagina },
    TamanoPagina: { type: sql.Int, value: filtros.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: filtros.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: filtros.direccion },
  });
}
