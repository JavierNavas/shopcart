import sql from 'mssql';
import { execSp, execSpFila, type Parametros } from '../../db/execSp.js';
import type { DireccionBody } from './direcciones.schemas.js';

// Una función por stored procedure de direcciones (027_SP_Clientes.sql).

export interface DireccionFila {
  IDDireccion: number;
  NombreRecibe: string;
  Linea1: string;
  Linea2: string | null;
  Zona: number | null;
  Municipio: string;
  Departamento: string;
  Telefono: string;
  Referencias: string | null;
}

const usuario = (idUsuario: number): Parametros => ({ IDUsuario: { type: sql.Int, value: idUsuario } });
const direccion = (idDireccion: number): Parametros => ({ IDDireccion: { type: sql.Int, value: idDireccion } });
const datos = (d: DireccionBody): Parametros => ({
  NombreRecibe: { type: sql.NVarChar(150), value: d.nombreRecibe },
  Linea1: { type: sql.NVarChar(200), value: d.linea1 },
  Linea2: { type: sql.NVarChar(200), value: d.linea2 },
  Zona: { type: sql.TinyInt, value: d.zona ?? null },
  Municipio: { type: sql.NVarChar(80), value: d.municipio },
  Departamento: { type: sql.NVarChar(50), value: d.departamento },
  Telefono: { type: sql.VarChar(20), value: d.telefono },
  Referencias: { type: sql.NVarChar(250), value: d.referencias },
});

export const listar = (idUsuario: number) =>
  execSp<DireccionFila>('dbo.SP_Clientes_ListarDirecciones', usuario(idUsuario));

export const crear = (idUsuario: number, d: DireccionBody) =>
  execSpFila<DireccionFila>('dbo.SP_Clientes_CrearDireccion', { ...usuario(idUsuario), ...datos(d) });

export const actualizar = (idUsuario: number, idDireccion: number, d: DireccionBody) =>
  execSpFila<DireccionFila>('dbo.SP_Clientes_ActualizarDireccion', {
    ...usuario(idUsuario),
    ...direccion(idDireccion),
    ...datos(d),
  });

export const eliminar = (idUsuario: number, idDireccion: number) =>
  execSp('dbo.SP_Clientes_EliminarDireccion', { ...usuario(idUsuario), ...direccion(idDireccion) });
