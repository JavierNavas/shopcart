import { AppError } from '../errors/AppError.js';
import { ESTADO_POR_CODIGO, esCodigoBase } from '../errors/codigos.js';

// Los SP lanzan errores de negocio con THROW 50xxx, 'CODIGO|mensaje'. Aquí se traducen a HTTP
// con el catálogo de errors/codigos.ts.

const PRIMER_ERROR_DE_NEGOCIO = 50000;

export interface ErrorSqlServer {
  number?: number;
  message?: string;
}

export function traducirErrorSql(err: ErrorSqlServer): AppError | undefined {
  if (err.number === undefined || err.number < PRIMER_ERROR_DE_NEGOCIO || !err.message) return undefined;
  const [codigo = '', ...resto] = err.message.split('|');
  // Un código fuera del catálogo (o una defensa de la base) es un error del servidor: errorHandler lo
  // registra con su número y mensaje, y al cliente le responde 500 genérico.
  if (!esCodigoBase(codigo)) return undefined;
  return new AppError(codigo, ESTADO_POR_CODIGO[codigo], resto.join('|') || codigo);
}
