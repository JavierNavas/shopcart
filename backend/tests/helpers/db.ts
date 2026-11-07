import sql from 'mssql';
import { afterAll, expect } from 'vitest';

// Conexiones a la base de pruebas (ShopCart_Test).
// - admin (sa): solo para preparar datos y para comprobar que los constraints rechazan inserts directos.
// - app (shopcart_app): la misma identidad que usa el API; solo puede ejecutar stored procedures.

export function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

export function configuracion(user: string, password: string): sql.config {
  return {
    server: process.env.DB_HOST ?? 'db',
    port: Number(process.env.DB_PORT ?? 1433),
    database: requerida('DB_NAME_TEST'),
    user,
    password,
    options: { encrypt: true, trustServerCertificate: true },
    pool: { max: 20, min: 0 },
  };
}

let admin: Promise<sql.ConnectionPool> | undefined;
let app: Promise<sql.ConnectionPool> | undefined;

export function conexionAdmin(): Promise<sql.ConnectionPool> {
  admin ??= new sql.ConnectionPool(configuracion('sa', requerida('MSSQL_SA_PASSWORD'))).connect();
  return admin;
}

export function conexionApp(): Promise<sql.ConnectionPool> {
  app ??= new sql.ConnectionPool(configuracion(requerida('DB_APP_USER'), requerida('DB_APP_PASSWORD'))).connect();
  return app;
}

afterAll(async () => {
  await Promise.all([admin, app].map(async (p) => (p ? (await p).close() : undefined)));
  admin = undefined;
  app = undefined;
});

export interface ParametroSp {
  type: sql.ISqlType | (() => sql.ISqlType);
  value: unknown;
}

export async function ejecutarSp<T = Record<string, unknown>>(
  pool: sql.ConnectionPool,
  nombre: string,
  params: Record<string, ParametroSp> = {},
): Promise<sql.IProcedureResult<T>> {
  const request = pool.request();
  for (const [clave, { type, value }] of Object.entries(params)) {
    request.input(clave, type, value);
  }
  return request.execute<T>(nombre);
}

/** Error de SQL Server tal como lo entrega mssql. */
interface ErrorSql {
  number?: number;
  message?: string;
  originalError?: { info?: { number?: number; message?: string } };
}

function numeroDe(err: ErrorSql): number | undefined {
  return err.number ?? err.originalError?.info?.number;
}

/**
 * Espera que la promesa falle con el número de error de SQL Server indicado
 * y, si se pasa, con el código de negocio antes de "|" (THROW 50xxx, 'CODIGO|mensaje').
 */
export async function esperarErrorSql(
  promesa: Promise<unknown>,
  numeros: number | number[],
  codigo?: string,
): Promise<void> {
  const esperados = Array.isArray(numeros) ? numeros : [numeros];
  let capturado: ErrorSql | undefined;
  try {
    await promesa;
  } catch (err) {
    capturado = err as ErrorSql;
  }
  expect(capturado, 'se esperaba un error de SQL Server').toBeDefined();
  expect(esperados).toContain(numeroDe(capturado ?? {}));
  if (codigo) expect(capturado?.message?.split('|')[0]).toBe(codigo);
}
