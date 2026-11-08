import sql from 'mssql';
import { execSp } from '../../db/execSp.js';

// Consulta de la bitácora (020_SP_Bitacora.sql). La escritura la hacen solo los SP de cada módulo.

export interface BitacoraFila {
  IDBitacora: number;
  Modulo: string;
  Entidad: string;
  IDEntidad: number;
  Accion: string;
  ValorAnterior: string | null;
  ValorNuevo: string | null;
  Fecha: Date;
  IDUsuario: number | null;
  NombreUsuario: string | null;
  CorreoUsuario: string | null;
  RolUsuario: string | null;
  TotalFilas: number;
}

export const listar = (
  idAccion: number,
  f: {
    modulo?: string;
    entidad?: string;
    idEntidad?: number;
    idUsuario?: number;
    accion?: string;
    desde?: Date;
    hasta?: Date;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: string;
  },
) =>
  execSp<BitacoraFila>('dbo.SP_Bitacora_Listar', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Modulo: { type: sql.VarChar(20), value: f.modulo ?? null },
    Entidad: { type: sql.VarChar(50), value: f.entidad ?? null },
    IDEntidad: { type: sql.BigInt, value: f.idEntidad ?? null },
    IDUsuario: { type: sql.Int, value: f.idUsuario ?? null },
    Accion: { type: sql.VarChar(20), value: f.accion ?? null },
    Desde: { type: sql.DateTime2(3), value: f.desde ?? null },
    Hasta: { type: sql.DateTime2(3), value: f.hasta ?? null },
    Pagina: { type: sql.Int, value: f.pagina },
    TamanoPagina: { type: sql.Int, value: f.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: f.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: f.direccion },
  });
