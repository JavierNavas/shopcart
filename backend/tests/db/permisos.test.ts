import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';

// El usuario de la aplicación solo puede ejecutar stored procedures (FR-033, SC-007).
// 229 = permiso denegado.

const PERMISO_DENEGADO = 229;

let app: sql.ConnectionPool;

beforeAll(async () => {
  app = await conexionApp();
});

describe('FR-033 / SC-007: usuario de aplicación con solo EXECUTE', () => {
  it.each([
    ['SELECT', 'SELECT TOP 1 * FROM dbo.Usuarios'],
    ['INSERT', "INSERT INTO dbo.Roles (Codigo, Nombre) VALUES ('X', 'X')"],
    ['UPDATE', "UPDATE dbo.Usuarios SET Nombres = 'X'"],
    ['DELETE', 'DELETE FROM dbo.Usuarios'],
    ['SELECT en bitácora', 'SELECT TOP 1 * FROM dbo.Bitacora'],
    ['DELETE en bitácora', 'DELETE FROM dbo.Bitacora'],
  ])('no puede hacer %s directo sobre tablas', async (_, consulta) => {
    await esperarErrorSql(app.request().query(consulta), PERMISO_DENEGADO);
  });

  it('no puede escribir en la bitácora llamando al SP interno', async () => {
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Bitacora_Registrar', {
        Modulo: { type: sql.VarChar(20), value: 'Catalogo' },
        Entidad: { type: sql.VarChar(50), value: 'Producto' },
        IDEntidad: { type: sql.BigInt, value: 1 },
        Accion: { type: sql.VarChar(20), value: 'CREAR' },
        ValorAnterior: { type: sql.NVarChar(sql.MAX), value: null },
        ValorNuevo: { type: sql.NVarChar(sql.MAX), value: '{}' },
        IDUsuario: { type: sql.Int, value: null },
      }),
      PERMISO_DENEGADO,
    );
  });

  it('no puede liberar reservas llamando al SP interno', async () => {
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Checkout_LiberarDeCarrito', { IDCarrito: { type: sql.Int, value: 1 } }),
      PERMISO_DENEGADO,
    );
  });

  it('sí puede ejecutar los stored procedures públicos', async () => {
    const resultado = await ejecutarSp(app, 'dbo.SP_Auth_ObtenerCredenciales', {
      Correo: { type: sql.NVarChar(254), value: 'nadie@prueba.gt' },
    });
    expect(resultado.recordset).toEqual([]);
  });
});
