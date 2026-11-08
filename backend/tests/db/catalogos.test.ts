import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin } from '../helpers/db.js';

let admin: sql.ConnectionPool;

async function filas<T>(consulta: string): Promise<T[]> {
  return (await admin.request().query<T>(consulta)).recordset;
}

beforeAll(async () => {
  admin = await conexionAdmin();
});

describe('catálogos fijos', () => {
  it('FR-009: existen exactamente los tres roles con IDs estables', async () => {
    expect(await filas('SELECT IDRol, Codigo FROM dbo.Roles ORDER BY IDRol')).toEqual([
      { IDRol: 1, Codigo: 'CLIENTE' },
      { IDRol: 2, Codigo: 'OPERADOR' },
      { IDRol: 3, Codigo: 'ADMIN' },
    ]);
  });

  it('FR-028: estados de pedido con sus IDs y si son finales', async () => {
    expect(
      await filas('SELECT IDEstadoPedido, Codigo, EsFinal FROM dbo.EstadosPedido ORDER BY IDEstadoPedido'),
    ).toEqual([
      { IDEstadoPedido: 1, Codigo: 'PendientePago', EsFinal: false },
      { IDEstadoPedido: 2, Codigo: 'Pagado', EsFinal: false },
      { IDEstadoPedido: 3, Codigo: 'EnPreparacion', EsFinal: false },
      { IDEstadoPedido: 4, Codigo: 'Despachado', EsFinal: false },
      { IDEstadoPedido: 5, Codigo: 'Entregado', EsFinal: false },
      { IDEstadoPedido: 6, Codigo: 'Cancelado', EsFinal: true },
      { IDEstadoPedido: 7, Codigo: 'DevueltoParcial', EsFinal: false },
      { IDEstadoPedido: 8, Codigo: 'Devuelto', EsFinal: true },
    ]);
  });

  it('FR-029a: transiciones permitidas con su rol', async () => {
    const transiciones = await filas<{ Transicion: string; EsAutomatica: boolean; Roles: string | null }>(`
      SELECT o.Codigo + '>' + d.Codigo AS Transicion, t.EsAutomatica,
             STRING_AGG(r.Codigo, ',') WITHIN GROUP (ORDER BY r.IDRol) AS Roles
      FROM dbo.TransicionesPedido t
      JOIN dbo.EstadosPedido o ON o.IDEstadoPedido = t.IDEstadoOrigen
      JOIN dbo.EstadosPedido d ON d.IDEstadoPedido = t.IDEstadoDestino
      LEFT JOIN dbo.TransicionPedidoRoles tr ON tr.IDTransicionPedido = t.IDTransicionPedido
      LEFT JOIN dbo.Roles r ON r.IDRol = tr.IDRol
      GROUP BY o.Codigo, d.Codigo, t.EsAutomatica, t.IDEstadoOrigen, t.IDEstadoDestino
      ORDER BY t.IDEstadoOrigen, t.IDEstadoDestino`);
    expect(transiciones).toEqual([
      { Transicion: 'PendientePago>Pagado', EsAutomatica: true, Roles: null },
      { Transicion: 'PendientePago>Cancelado', EsAutomatica: true, Roles: 'CLIENTE' },
      { Transicion: 'Pagado>EnPreparacion', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'Pagado>Cancelado', EsAutomatica: false, Roles: 'CLIENTE,OPERADOR,ADMIN' },
      { Transicion: 'EnPreparacion>Despachado', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'EnPreparacion>Cancelado', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'Despachado>Entregado', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'Entregado>DevueltoParcial', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'Entregado>Devuelto', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
      { Transicion: 'DevueltoParcial>Devuelto', EsAutomatica: false, Roles: 'OPERADOR,ADMIN' },
    ]);
  });

  it('FR-028: tipos de movimiento de inventario con signo y si exigen motivo', async () => {
    expect(
      await filas('SELECT Codigo, Signo, RequiereMotivo FROM dbo.TiposMovimiento ORDER BY IDTipoMovimiento'),
    ).toEqual([
      { Codigo: 'ENTRADA', Signo: 1, RequiereMotivo: false },
      { Codigo: 'VENTA', Signo: -1, RequiereMotivo: false },
      { Codigo: 'AJUSTE_POSITIVO', Signo: 1, RequiereMotivo: true },
      { Codigo: 'AJUSTE_NEGATIVO', Signo: -1, RequiereMotivo: true },
      { Codigo: 'DEVOLUCION', Signo: 1, RequiereMotivo: false },
      { Codigo: 'CANCELACION', Signo: 1, RequiereMotivo: false },
    ]);
  });

  it('FR-028: parámetros con sus valores por defecto', async () => {
    expect(await filas('SELECT Clave, Valor, TipoDato FROM dbo.Parametros ORDER BY Clave')).toEqual([
      { Clave: 'CostoEnvio', Valor: '35.00', TipoDato: 'DECIMAL' },
      { Clave: 'HorasCarritoAbandonado', Valor: '24', TipoDato: 'ENTERO' },
      { Clave: 'HorasVigenciaIdempotencia', Valor: '24', TipoDato: 'ENTERO' },
      { Clave: 'MaxIntentosLogin', Valor: '4', TipoDato: 'ENTERO' },
      { Clave: 'MaxMinutosReservaSinPagar', Valor: '60', TipoDato: 'ENTERO' },
      { Clave: 'MinutosBloqueoLogin', Valor: '60', TipoDato: 'ENTERO' },
      { Clave: 'MinutosReserva', Valor: '15', TipoDato: 'ENTERO' },
      { Clave: 'MontoEnvioGratis', Valor: '250.00', TipoDato: 'DECIMAL' },
      { Clave: 'PorcentajeIVA', Valor: '12.00', TipoDato: 'DECIMAL' },
    ]);
  });
});
