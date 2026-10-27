import { beforeAll, describe, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin, esperarErrorSql } from '../helpers/db.js';
import { insertar } from '../helpers/escenario.js';

let admin: sql.ConnectionPool;

beforeAll(async () => {
  admin = await conexionAdmin();
});

async function registro(valores: Record<string, unknown> = {}): Promise<number> {
  return insertar(admin, 'Bitacora', {
    Modulo: 'Catalogo',
    Entidad: 'Producto',
    IDEntidad: 1,
    Accion: 'MODIFICAR',
    ValorAnterior: '{"Precio":100.00}',
    ValorNuevo: '{"Precio":90.00}',
    ...valores,
  });
}

describe('FR-031 / RF-09-AC1: bitácora inmutable', () => {
  it('no se puede modificar, ni siquiera con sa', async () => {
    const id = await registro();
    await esperarErrorSql(
      admin.request().input('id', id).query("UPDATE dbo.Bitacora SET Accion = 'CREAR' WHERE IDBitacora = @id"),
      50901,
      'BITACORA_INMUTABLE',
    );
  });

  it('no se puede eliminar, ni siquiera con sa', async () => {
    const id = await registro();
    await esperarErrorSql(
      admin.request().input('id', id).query('DELETE FROM dbo.Bitacora WHERE IDBitacora = @id'),
      50901,
      'BITACORA_INMUTABLE',
    );
  });

  it('los valores anterior y nuevo deben ser JSON válido', async () => {
    await esperarErrorSql(registro({ ValorNuevo: 'no-json' }), 547);
  });

  it('el módulo y la acción deben pertenecer al catálogo', async () => {
    await esperarErrorSql(registro({ Modulo: 'Otro' }), 547);
    await esperarErrorSql(registro({ Accion: 'BORRAR' }), 547);
  });
});
