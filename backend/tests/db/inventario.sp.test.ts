import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { actualizar, crearVariante } from '../helpers/escenario.js';

// RF-03: movimientos de inventario con kardex, bitácora y verificación kardex = existencia.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idOperador: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  ({ idUsuario: idOperador } = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' }));
});

interface Existencia {
  IDVariante: number;
  ExistenciaFisica: number;
  ExistenciaReservada: number;
  ExistenciaDisponible: number;
}

/** Variante sin existencia: toda su existencia entra por movimientos, así el kardex cuadra. */
const varianteVacia = () => crearVariante(admin, { ExistenciaFisica: 0 });

function entrada(idVariante: number, cantidad: number, motivo: string | null = null, idAccion = idOperador) {
  return ejecutarSp<Existencia>(app, 'dbo.SP_Inventario_RegistrarEntrada', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    IDVariante: { type: sql.Int, value: idVariante },
    Cantidad: { type: sql.Int, value: cantidad },
    Motivo: { type: sql.NVarChar(250), value: motivo },
  });
}

function ajuste(idVariante: number, cantidad: number, motivo: string | null, idAccion = idOperador) {
  return ejecutarSp<Existencia>(app, 'dbo.SP_Inventario_AjustarExistencia', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    IDVariante: { type: sql.Int, value: idVariante },
    Cantidad: { type: sql.Int, value: cantidad },
    Motivo: { type: sql.NVarChar(250), value: motivo },
  });
}

function kardex(idVariante: number, pagina = 1, tamano = 20) {
  return ejecutarSp<{
    CodigoTipo: string;
    Cantidad: number;
    ExistenciaAnterior: number;
    ExistenciaResultante: number;
    Motivo: string | null;
    IDUsuario: number;
    TotalFilas: number;
  }>(app, 'dbo.SP_Inventario_ListarKardex', {
    IDUsuarioAccion: { type: sql.Int, value: idOperador },
    IDVariante: { type: sql.Int, value: idVariante },
    Pagina: { type: sql.Int, value: pagina },
    TamanoPagina: { type: sql.Int, value: tamano },
  });
}

async function diferencias(idVariante: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.Int, idVariante)
    .query('SELECT * FROM dbo.VW_Inventario_DiferenciasKardex WHERE IDVariante = @id');
  return recordset;
}

describe('FR-110: entrada por compra', () => {
  it('suma a la existencia, escribe kardex con usuario y bitácora', async () => {
    const { idVariante } = await varianteVacia();
    const { recordset } = await entrada(idVariante, 12, 'Factura 123');
    expect(recordset[0]).toMatchObject({ ExistenciaFisica: 12, ExistenciaReservada: 0, ExistenciaDisponible: 12 });

    const { recordset: movimientos } = await kardex(idVariante);
    expect(movimientos).toHaveLength(1);
    expect(movimientos[0]).toMatchObject({
      CodigoTipo: 'ENTRADA',
      Cantidad: 12,
      ExistenciaAnterior: 0,
      ExistenciaResultante: 12,
      Motivo: 'Factura 123',
      IDUsuario: idOperador,
    });

    const bitacora = await admin
      .request()
      .input('id', sql.BigInt, idVariante)
      .query<{ Accion: string; ValorAnterior: string; ValorNuevo: string; IDUsuario: number }>(
        `SELECT Accion, ValorAnterior, ValorNuevo, IDUsuario FROM dbo.Bitacora
         WHERE Modulo = 'Inventario' AND Entidad = 'Variante' AND IDEntidad = @id`,
      );
    expect(bitacora.recordset).toHaveLength(1);
    expect(bitacora.recordset[0]).toMatchObject({ Accion: 'MODIFICAR', IDUsuario: idOperador });
    expect(JSON.parse(bitacora.recordset[0]?.ValorAnterior ?? '{}')).toMatchObject({ ExistenciaFisica: 0 });
    expect(JSON.parse(bitacora.recordset[0]?.ValorNuevo ?? '{}')).toMatchObject({
      ExistenciaFisica: 12,
      Movimiento: 'ENTRADA',
    });
  });

  it.each([0, -3])('rechaza la cantidad %i', async (cantidad) => {
    const { idVariante } = await varianteVacia();
    await esperarErrorSql(entrada(idVariante, cantidad), 50001, 'VALIDACION');
  });

  it('un CLIENTE no puede mover inventario; variante inexistente → 50004', async () => {
    const { idVariante } = await varianteVacia();
    const cliente = await crearUsuarioDirecto(admin);
    await esperarErrorSql(entrada(idVariante, 1, null, cliente.idUsuario), 50003, 'PERMISO_DENEGADO');
    await esperarErrorSql(entrada(2_000_000_000, 1), 50004, 'NO_ENCONTRADO');
  });
});

describe('FR-111: ajuste manual', () => {
  it('RF-03-AC2: exige motivo', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 5);
    await esperarErrorSql(ajuste(idVariante, -1, null), 50001, 'VALIDACION');
    await esperarErrorSql(ajuste(idVariante, -1, '   '), 50001, 'VALIDACION');
    await esperarErrorSql(ajuste(idVariante, 0, 'Conteo'), 50001, 'VALIDACION');
  });

  it('ajusta en ambos sentidos con el tipo correcto', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 5);
    await ajuste(idVariante, -2, 'Producto dañado');
    const { recordset } = await ajuste(idVariante, 1, 'Conteo físico');
    expect(recordset[0]?.ExistenciaFisica).toBe(4);
    const { recordset: movimientos } = await kardex(idVariante);
    expect(movimientos.map((m) => m.CodigoTipo)).toEqual(['AJUSTE_POSITIVO', 'AJUSTE_NEGATIVO', 'ENTRADA']);
  });

  it('RF-03-AC2: no deja la existencia en negativo', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 3);
    await esperarErrorSql(ajuste(idVariante, -4, 'Robo'), 50402, 'EXISTENCIA_INSUFICIENTE');
  });

  it('no deja la existencia física por debajo de lo reservado', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 5);
    await actualizar(admin, 'Variantes', 'IDVariante', idVariante, { ExistenciaReservada: 3 });
    await esperarErrorSql(ajuste(idVariante, -3, 'Merma'), 50402, 'EXISTENCIA_INSUFICIENTE');
    const { recordset } = await ajuste(idVariante, -2, 'Merma');
    expect(recordset[0]).toMatchObject({ ExistenciaFisica: 3, ExistenciaReservada: 3, ExistenciaDisponible: 0 });
  });

  it('FR-112: dos ajustes simultáneos no dejan la existencia en negativo', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 5);
    const resultados = await Promise.allSettled([ajuste(idVariante, -4, 'Merma A'), ajuste(idVariante, -4, 'Merma B')]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rechazo = resultados.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect((rechazo?.reason as { number?: number }).number).toBe(50402);
    expect(await diferencias(idVariante)).toEqual([]);
  });
});

describe('FR-113 / FR-114: kardex y verificación', () => {
  it('RF-03-AC1: la existencia coincide con la suma del kardex', async () => {
    const { idVariante } = await varianteVacia();
    await entrada(idVariante, 10);
    await ajuste(idVariante, -3, 'Conteo');
    await entrada(idVariante, 2);
    const { recordset } = await admin
      .request()
      .input('id', sql.Int, idVariante)
      .query<{ Fisica: number; Suma: number }>(
        `SELECT v.ExistenciaFisica AS Fisica, (SELECT SUM(Cantidad) FROM dbo.Kardex WHERE IDVariante = @id) AS Suma
         FROM dbo.Variantes AS v WHERE v.IDVariante = @id`,
      );
    expect(recordset[0]).toEqual({ Fisica: 9, Suma: 9 });
    expect(await diferencias(idVariante)).toEqual([]);
  });

  it('la vista detecta una existencia cambiada por fuera del kardex', async () => {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 7 });
    expect(await diferencias(idVariante)).toEqual([
      expect.objectContaining({ IDVariante: idVariante, ExistenciaFisica: 7, SumaKardex: 0 }),
    ]);
  });

  it('el kardex se pagina del más reciente al más antiguo', async () => {
    const { idVariante } = await varianteVacia();
    for (const n of [1, 2, 3]) await entrada(idVariante, n);
    const { recordset } = await kardex(idVariante, 1, 2);
    expect(recordset.map((m) => m.Cantidad)).toEqual([3, 2]);
    expect(recordset[0]?.TotalFilas).toBe(3);
  });

  it('la aplicación no puede llamar al SP interno de movimientos', async () => {
    const { idVariante } = await varianteVacia();
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Inventario_RegistrarMovimiento', {
        IDUsuario: { type: sql.Int, value: idOperador },
        IDVariante: { type: sql.Int, value: idVariante },
        CodigoTipo: { type: sql.VarChar(20), value: 'ENTRADA' },
        Cantidad: { type: sql.Int, value: 1000 },
      }),
      229,
    );
  });
});
