import sql from 'mssql';
import { env } from '../config/env.js';

// Pool único con el usuario de la aplicación (solo EXECUTE sobre stored procedures).
let pool: Promise<sql.ConnectionPool> | undefined;

export function obtenerPool(): Promise<sql.ConnectionPool> {
  pool ??= new sql.ConnectionPool({
    server: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_APP_USER,
    password: env.DB_APP_PASSWORD,
    options: { encrypt: true, trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE },
    pool: { max: 20, min: 0, idleTimeoutMillis: 30_000 },
  })
    .connect()
    .catch((err: unknown) => {
      pool = undefined;
      throw err;
    });
  return pool;
}

export async function cerrarPool(): Promise<void> {
  if (!pool) return;
  const actual = pool;
  pool = undefined;
  await (await actual).close();
}
