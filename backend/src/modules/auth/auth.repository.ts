import sql from 'mssql';
import { execSp, execSpUno } from '../../db/execSp.js';
import type { CodigoRol } from '../../types/express.js';

// Una función por stored procedure (contracts/sp-auth-usuarios.md).

export interface UsuarioFila {
  IDUsuario: number;
  Correo: string;
  Nombres: string;
  Apellidos: string;
  CodigoRol: CodigoRol;
}

export interface PerfilFila extends UsuarioFila {
  Telefono: string | null;
  Activo: boolean;
}

export interface CredencialesFila {
  IDUsuario: number;
  HashContrasena: string;
  CodigoRol: CodigoRol;
  Activo: boolean;
  BloqueadoHasta: Date | null;
}

function obligatorio<T>(fila: T | undefined, sp: string): T {
  if (!fila) throw new Error(`${sp} no devolvió resultado`);
  return fila;
}

export async function registrarCliente(datos: {
  correo: string;
  hashContrasena: string;
  nombres: string;
  apellidos: string;
  telefono?: string;
}): Promise<UsuarioFila> {
  const fila = await execSpUno<UsuarioFila>('dbo.SP_Auth_RegistrarCliente', {
    Correo: { type: sql.NVarChar(254), value: datos.correo },
    HashContrasena: { type: sql.VarChar(255), value: datos.hashContrasena },
    Nombres: { type: sql.NVarChar(100), value: datos.nombres },
    Apellidos: { type: sql.NVarChar(100), value: datos.apellidos },
    Telefono: { type: sql.VarChar(20), value: datos.telefono ?? null },
  });
  return obligatorio(fila, 'SP_Auth_RegistrarCliente');
}

export function obtenerCredenciales(correo: string): Promise<CredencialesFila | undefined> {
  return execSpUno<CredencialesFila>('dbo.SP_Auth_ObtenerCredenciales', {
    Correo: { type: sql.NVarChar(254), value: correo },
  });
}

export async function registrarAccesoFallido(
  idUsuario: number,
): Promise<{ IntentosFallidos: number; BloqueadoHasta: Date | null }> {
  const fila = await execSpUno<{ IntentosFallidos: number; BloqueadoHasta: Date | null }>(
    'dbo.SP_Auth_RegistrarAccesoFallido',
    { IDUsuario: { type: sql.Int, value: idUsuario } },
  );
  return obligatorio(fila, 'SP_Auth_RegistrarAccesoFallido');
}

export async function registrarAccesoExitoso(datos: {
  idUsuario: number;
  hashToken: Buffer;
  familia: string;
  expiraEn: Date;
}): Promise<UsuarioFila> {
  const fila = await execSpUno<UsuarioFila>('dbo.SP_Auth_RegistrarAccesoExitoso', {
    IDUsuario: { type: sql.Int, value: datos.idUsuario },
    HashToken: { type: sql.VarBinary(32), value: datos.hashToken },
    Familia: { type: sql.UniqueIdentifier, value: datos.familia },
    ExpiraEn: { type: sql.DateTime2(3), value: datos.expiraEn },
  });
  return obligatorio(fila, 'SP_Auth_RegistrarAccesoExitoso');
}

export async function rotarRefreshToken(datos: {
  hashActual: Buffer;
  hashNuevo: Buffer;
  expiraEn: Date;
}): Promise<{ IDUsuario: number; CodigoRol: CodigoRol }> {
  const fila = await execSpUno<{ IDUsuario: number; CodigoRol: CodigoRol }>('dbo.SP_Auth_RotarRefreshToken', {
    HashTokenActual: { type: sql.VarBinary(32), value: datos.hashActual },
    HashTokenNuevo: { type: sql.VarBinary(32), value: datos.hashNuevo },
    ExpiraEn: { type: sql.DateTime2(3), value: datos.expiraEn },
  });
  return obligatorio(fila, 'SP_Auth_RotarRefreshToken');
}

export async function cerrarSesion(hashToken: Buffer): Promise<void> {
  await execSp('dbo.SP_Auth_CerrarSesion', {
    HashToken: { type: sql.VarBinary(32), value: hashToken },
  });
}

export async function obtenerPerfil(idUsuario: number): Promise<PerfilFila> {
  const fila = await execSpUno<PerfilFila>('dbo.SP_Auth_ObtenerPerfil', {
    IDUsuario: { type: sql.Int, value: idUsuario },
  });
  return obligatorio(fila, 'SP_Auth_ObtenerPerfil');
}
