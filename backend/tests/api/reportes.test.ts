import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';

// RF-08 por HTTP: /api/admin/reportes, solo para administradores. Los cálculos se prueban en tests/db.

const app = crearApp();
let comoAdmin: { Authorization: string };
let comoOperador: { Authorization: string };

const bearer = (idUsuario: number, rol: 'CLIENTE' | 'OPERADOR' | 'ADMIN') => ({
  Authorization: `Bearer ${firmarAccessToken(idUsuario, rol).accessToken}`,
});

beforeAll(async () => {
  const admin = await conexionAdmin();
  comoAdmin = bearer((await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario, 'ADMIN');
  comoOperador = bearer((await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario, 'OPERADOR');
});

const periodo = { desde: '2026-01-05', hasta: '2026-01-11' };

describe('reportes del administrador', () => {
  it('resumen y ventas por periodo con días sin ventas en cero', async () => {
    const resumen = await request(app).get('/api/admin/reportes/resumen').query(periodo).set(comoAdmin);
    expect(resumen.status).toBe(200);
    expect(resumen.body).toMatchObject({
      desde: '2026-01-05',
      hasta: '2026-01-11',
      pedidos: expect.any(Number),
      ventasBrutas: expect.any(Number),
      devoluciones: expect.any(Number),
      ventasNetas: expect.any(Number),
      ticketPromedio: expect.any(Number),
      unidadesVendidas: expect.any(Number),
      pedidosCancelados: expect.any(Number),
      carritosAbandonados: expect.any(Number),
    });

    const ventas = await request(app)
      .get('/api/admin/reportes/ventas')
      .query({ ...periodo, agrupacion: 'DIA' })
      .set(comoAdmin);
    expect(ventas.status).toBe(200);
    expect(ventas.body.agrupacion).toBe('DIA');
    expect(ventas.body.items).toHaveLength(7);
    expect(ventas.body.items[0]).toEqual({
      periodo: '2026-01-05',
      pedidos: expect.any(Number),
      ventasBrutas: expect.any(Number),
      devoluciones: expect.any(Number),
      ventasNetas: expect.any(Number),
      ticketPromedio: expect.any(Number),
    });
  });

  it('categorías, productos más vendidos y carritos abandonados', async () => {
    const categorias = await request(app).get('/api/admin/reportes/ventas-por-categoria').query(periodo).set(comoAdmin);
    expect([categorias.status, Array.isArray(categorias.body.items)]).toEqual([200, true]);

    const top = await request(app)
      .get('/api/admin/reportes/top-productos')
      .query({ ...periodo, limite: 5 })
      .set(comoAdmin);
    expect([top.status, Array.isArray(top.body.items)]).toEqual([200, true]);

    const carritos = await request(app)
      .get('/api/admin/reportes/carritos-abandonados')
      .query({ horas: 1 })
      .set(comoAdmin);
    expect(carritos.status).toBe(200);
    expect(carritos.body).toMatchObject({ items: expect.any(Array), page: 1, pageSize: 20, total: expect.any(Number) });
  });

  it('valida los filtros y solo el administrador entra', async () => {
    const mala = await request(app).get('/api/admin/reportes/ventas').query({ agrupacion: 'HORA' }).set(comoAdmin);
    expect([mala.status, mala.body.error.code]).toEqual([400, 'VALIDACION']);
    expect(
      (await request(app).get('/api/admin/reportes/resumen').query({ desde: '05/01/2026' }).set(comoAdmin)).status,
    ).toBe(400);
    expect(
      (await request(app).get('/api/admin/reportes/top-productos').query({ limite: 51 }).set(comoAdmin)).status,
    ).toBe(400);

    const invertido = await request(app)
      .get('/api/admin/reportes/resumen')
      .query({ desde: '2026-02-01', hasta: '2026-01-01' })
      .set(comoAdmin);
    expect([invertido.status, invertido.body.error.code]).toEqual([400, 'VALIDACION']);

    expect((await request(app).get('/api/admin/reportes/resumen').set(comoOperador)).status).toBe(403);
    expect((await request(app).get('/api/admin/reportes/resumen')).status).toBe(401);
  });
});
