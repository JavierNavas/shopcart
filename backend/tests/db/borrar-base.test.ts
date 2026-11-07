import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, configuracion, requerida } from '../helpers/db.js';

// El reinicio que usa migrate.sh: una base a medio borrar dejaba a la API sin conexión.

const SCRIPT = readFileSync('../database/borrar_base.sql', 'utf8');

let admin: sql.ConnectionPool;
const abiertas: { pool: sql.ConnectionPool; transaccion: sql.Transaction }[] = [];
const creadas: string[] = [];

const borrar = (base: string) => admin.request().batch(SCRIPT.replaceAll('$(DbName)', base));

async function crearBase() {
  const base = `ShopCart_Borrar_${randomBytes(4).toString('hex')}`;
  await admin.request().batch(`CREATE DATABASE [${base}]`);
  creadas.push(base);
  return base;
}

async function sesionDentro(base: string) {
  const conf = configuracion('sa', requerida('MSSQL_SA_PASSWORD'));
  const pool = await new sql.ConnectionPool({ ...conf, database: base }).connect();
  // Con la transacción abierta la conexión se queda dentro; un pool ocioso no retiene la sesión.
  const transaccion = new sql.Transaction(pool);
  await transaccion.begin();
  abiertas.push({ pool, transaccion });
  await new sql.Request(transaccion).query('SELECT 1 AS Uno');
}

const accesoDe = async (base: string) => {
  const r = await admin
    .request()
    .input('Base', sql.NVarChar(128), base)
    .query<{ acceso: string }>('SELECT user_access_desc AS acceso FROM sys.databases WHERE name = @Base');
  return r.recordset[0]?.acceso;
};

beforeAll(async () => {
  admin = await conexionAdmin();
});

afterEach(async () => {
  for (const { pool, transaccion } of abiertas.splice(0)) {
    await transaccion.rollback().catch(() => undefined);
    await pool.close().catch(() => undefined);
  }
  for (const base of creadas.splice(0)) {
    await admin
      .request()
      .batch(
        `IF DB_ID(N'${base}_Foto') IS NOT NULL DROP DATABASE [${base}_Foto];
         IF DB_ID(N'${base}') IS NOT NULL BEGIN
           ALTER DATABASE [${base}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${base}];
         END`,
      )
      .catch(() => undefined);
  }
});

describe('reinicio de una base (borrar_base.sql)', () => {
  it('borra la base aunque un administrador tenga una sesión abierta en ella', async () => {
    const base = await crearBase();
    await sesionDentro(base);

    await borrar(base);

    expect(await accesoDe(base)).toBeUndefined();
  });

  it('si no se puede borrar, avisa y la deja disponible para la aplicación', async () => {
    const base = await crearBase();
    // SQL Server no borra una base que tiene instantáneas.
    await admin.request().batch(
      `CREATE DATABASE [${base}_Foto] ON (NAME = N'${base}', FILENAME = N'/tmp/${base}.ss')
       AS SNAPSHOT OF [${base}]`,
    );

    await expect(borrar(base)).rejects.toThrow();

    expect(await accesoDe(base)).toBe('MULTI_USER');
  });

  it('una base que no existe no es un error', async () => {
    await expect(borrar('ShopCart_NoExiste_x')).resolves.toBeDefined();
  });
});
