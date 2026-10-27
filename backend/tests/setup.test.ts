import { describe, expect, it } from 'vitest';
import { conexionAdmin } from './helpers/db.js';

describe('infraestructura de pruebas', () => {
  it('se conecta a la base de pruebas, nunca a la de desarrollo', async () => {
    const admin = await conexionAdmin();
    const { recordset } = await admin.request().query<{ Base: string }>('SELECT DB_NAME() AS Base');
    expect(recordset[0]?.Base).toBe(process.env.DB_NAME_TEST);
    expect(recordset[0]?.Base).toMatch(/_Test$/);
  });
});
