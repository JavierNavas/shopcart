import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin } from '../helpers/db.js';

// Valida el modelo contra el catálogo de SQL Server: estándar de nombres, tipos y llaves.

const TABLAS = [
  'Roles',
  'Usuarios',
  'RefreshTokens',
  'Parametros',
  'Categorias',
  'Productos',
  'ProductoImagenes',
  'Atributos',
  'AtributoValores',
  'Variantes',
  'VarianteAtributos',
  'Direcciones',
  'Cupones',
  'CuponUsos',
  'Carritos',
  'CarritoDetalle',
  'EstadosPedido',
  'TransicionesPedido',
  'TransicionPedidoRoles',
  'Checkouts',
  'CheckoutDetalle',
  'Pedidos',
  'PedidoDetalle',
  'PedidoHistorialEstados',
  'Pagos',
  'Devoluciones',
  'DevolucionDetalle',
  'ClavesIdempotencia',
  'TiposMovimiento',
  'Kardex',
  'Bitacora',
];

const CATALOGOS_FIJOS = ['Roles', 'EstadosPedido', 'TiposMovimiento'];

let admin: sql.ConnectionPool;

async function filas<T>(consulta: string): Promise<T[]> {
  return (await admin.request().query<T>(consulta)).recordset;
}

beforeAll(async () => {
  admin = await conexionAdmin();
});

describe('esquema de la base de datos', () => {
  it('FR-034: existen todas las tablas del modelo', async () => {
    const existentes = (await filas<{ name: string }>('SELECT name FROM sys.tables')).map((t) => t.name);
    expect(existentes).toEqual(expect.arrayContaining(TABLAS));
  });

  it('FR-025: toda tabla tiene llave primaria llamada PK_<Tabla>', async () => {
    const sinPk = await filas<{ tabla: string; pk: string | null }>(`
      SELECT t.name AS tabla, k.name AS pk
      FROM sys.tables t
      LEFT JOIN sys.key_constraints k ON k.parent_object_id = t.object_id AND k.type = 'PK'
      WHERE k.name IS NULL OR k.name <> 'PK_' + t.name`);
    expect(sinPk).toEqual([]);
  });

  it('FR-026: ninguna columna usa FLOAT ni REAL', async () => {
    const flotantes = await filas<{ columna: string }>(`
      SELECT OBJECT_NAME(c.object_id) + '.' + c.name AS columna
      FROM sys.columns c JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      JOIN sys.tables t ON t.object_id = c.object_id
      WHERE ty.name IN ('float', 'real')`);
    expect(flotantes).toEqual([]);
  });

  it('FR-026: los montos son DECIMAL(18,2)', async () => {
    const montos = await filas<{ columna: string; tipo: string }>(`
      SELECT t.name + '.' + c.name AS columna,
             ty.name + '(' + CAST(c.precision AS VARCHAR) + ',' + CAST(c.scale AS VARCHAR) + ')' AS tipo
      FROM sys.columns c
      JOIN sys.tables t ON t.object_id = c.object_id
      JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      WHERE (c.name IN ('Precio', 'Subtotal', 'Descuento', 'CostoEnvio', 'Total', 'IVA', 'PrecioUnitario',
                        'DescuentoLinea', 'TotalLinea')
             OR c.name LIKE 'Monto%'
             OR (t.name = 'Cupones' AND c.name = 'Valor'))
        AND NOT (ty.name = 'decimal' AND c.precision = 18 AND c.scale = 2)`);
    expect(montos).toEqual([]);
  });

  it('FR-032: todas las fechas son DATETIME2(3)', async () => {
    const fechas = await filas<{ columna: string }>(`
      SELECT OBJECT_NAME(c.object_id) + '.' + c.name AS columna
      FROM sys.columns c JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      JOIN sys.tables t ON t.object_id = c.object_id
      WHERE ty.name IN ('datetime', 'smalldatetime', 'date', 'datetimeoffset', 'datetime2')
        AND NOT (ty.name = 'datetime2' AND c.scale = 3)`);
    expect(fechas).toEqual([]);
  });

  it('FR-036: toda llave foránea tiene un índice que la cubre (salvo catálogos fijos)', async () => {
    const sinIndice = await filas<{ fk: string }>(`
      SELECT fk.name AS fk
      FROM sys.foreign_keys fk
      JOIN sys.foreign_key_columns fc ON fc.constraint_object_id = fk.object_id AND fc.constraint_column_id = 1
      WHERE OBJECT_NAME(fk.referenced_object_id) NOT IN (${CATALOGOS_FIJOS.map((t) => `'${t}'`).join(',')})
        AND NOT EXISTS (
          SELECT 1 FROM sys.index_columns ic
          WHERE ic.object_id = fk.parent_object_id
            AND ic.column_id = fc.parent_column_id
            AND ic.key_ordinal = 1)`);
    expect(sinIndice).toEqual([]);
  });

  it('FR-034: llaves foráneas se llaman FK_<Tabla>_<Referencia>', async () => {
    const mal = await filas<{ fk: string }>(`
      SELECT name AS fk FROM sys.foreign_keys
      WHERE name NOT LIKE 'FK[_]' + OBJECT_NAME(parent_object_id) + '[_]' + OBJECT_NAME(referenced_object_id) + '%'`);
    expect(mal).toEqual([]);
  });

  it('FR-034: UNIQUE, CHECK, DEFAULT, índices y triggers siguen el estándar', async () => {
    const mal = await filas<{ objeto: string }>(`
      SELECT name AS objeto FROM sys.key_constraints WHERE type = 'UQ' AND name NOT LIKE 'UQ[_]%'
      UNION ALL SELECT name FROM sys.check_constraints WHERE name NOT LIKE 'CK[_]%'
      UNION ALL SELECT name FROM sys.default_constraints WHERE name NOT LIKE 'DF[_]%'
      UNION ALL SELECT name FROM sys.triggers WHERE parent_class = 1 AND name NOT LIKE 'TR[_]%'
      UNION ALL
      SELECT i.name FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id
      WHERE i.is_primary_key = 0 AND i.is_unique_constraint = 0 AND i.type > 0
        AND ((i.is_unique = 1 AND i.name NOT LIKE 'UX[_]%') OR (i.is_unique = 0 AND i.name NOT LIKE 'IX[_]%'))`);
    expect(mal).toEqual([]);
  });

  it('FR-034: los stored procedures se llaman SP_Modulo_Proceso', async () => {
    const mal = await filas<{ sp: string }>(`
      SELECT name AS sp FROM sys.procedures WHERE name NOT LIKE 'SP[_][A-Z]%[_][A-Z]%'`);
    expect(mal).toEqual([]);
  });

  it('FR-025: llaves foráneas y CHECK están habilitados y son confiables', async () => {
    const noConfiables = await filas<{ nombre: string }>(`
      SELECT name AS nombre FROM sys.foreign_keys WHERE is_not_trusted = 1 OR is_disabled = 1
      UNION ALL
      SELECT name FROM sys.check_constraints WHERE is_not_trusted = 1 OR is_disabled = 1`);
    expect(noConfiables).toEqual([]);
  });
});
