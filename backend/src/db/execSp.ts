import sql from 'mssql';
import { obtenerPool } from './pool.js';
import { traducirErrorSql, type ErrorSqlServer } from './sqlErrors.js';

// Único punto del backend que habla con la base de datos: solo ejecuta stored procedures
// con parámetros tipados (request.input). Nunca se usa request.query ni se arma SQL.

export interface Parametro {
  type: sql.ISqlType | (() => sql.ISqlType);
  value: unknown;
}

export type Parametros = Record<string, Parametro>;

export async function execSp<T>(nombre: `dbo.SP_${string}`, parametros: Parametros = {}): Promise<T[]> {
  const request = (await obtenerPool()).request();
  for (const [clave, { type, value }] of Object.entries(parametros)) {
    request.input(clave, type, value);
  }
  try {
    const resultado = await request.execute<T>(nombre);
    return resultado.recordset ?? [];
  } catch (err) {
    throw traducirErrorSql(err as ErrorSqlServer) ?? err;
  }
}

export async function execSpUno<T>(nombre: `dbo.SP_${string}`, parametros: Parametros = {}): Promise<T | undefined> {
  return (await execSp<T>(nombre, parametros))[0];
}

/** Para SP que siempre devuelven una fila (o lanzan error): sin fila es un fallo interno. */
export async function execSpFila<T>(nombre: `dbo.SP_${string}`, parametros: Parametros = {}): Promise<T> {
  const fila = await execSpUno<T>(nombre, parametros);
  if (!fila) throw new Error(`${nombre} no devolvió resultado`);
  return fila;
}
