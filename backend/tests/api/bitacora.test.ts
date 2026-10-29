import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin, conexionApp } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { comprar, type Compra } from '../helpers/compra.js';

// RF-09 por HTTP: GET /api/admin/bitacora, solo administrador.

const app = crearApp();
let comoAdmin: { Authorization: string };
let comoOperador: { Authorization: string };
let compra: Compra;

const bearer = (idUsuario: number, rol: 'CLIENTE' | 'OPERADOR' | 'ADMIN') => ({
  Authorization: `Bearer ${firmarAccessToken(idUsuario, rol).accessToken}`,
});

beforeAll(async () => {
  const [app_, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  comoAdmin = bearer((await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario, 'ADMIN');
  comoOperador = bearer((await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario, 'OPERADOR');
  compra = await comprar(app_, admin);
});

describe('bitácora del administrador', () => {
  it('lista por módulo y entidad con los valores como objetos', async () => {
    const res = await request(app)
      .get('/api/admin/bitacora')
      .query({ modulo: 'Pedidos', entidad: 'Pedido', idEntidad: compra.idPedido })
      .set(comoAdmin);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 1 });
    expect(res.body.items[0]).toEqual({
      idBitacora: expect.any(Number),
      modulo: 'Pedidos',
      entidad: 'Pedido',
      idEntidad: compra.idPedido,
      accion: 'CREAR',
      valorAnterior: null,
      valorNuevo: expect.objectContaining({ Estado: 'Pagado', NumeroPedido: expect.stringMatching(/^SC-/) }),
      usuario: { idUsuario: compra.idUsuario, nombre: expect.any(String), correo: expect.any(String), rol: 'CLIENTE' },
      fecha: expect.any(String),
    });
  });

  it('valida los filtros y solo el administrador entra', async () => {
    const mala = await request(app).get('/api/admin/bitacora').query({ modulo: 'Otro' }).set(comoAdmin);
    expect([mala.status, mala.body.error.code]).toEqual([400, 'VALIDACION']);
    expect((await request(app).get('/api/admin/bitacora').query({ desde: '2026-01-01' }).set(comoAdmin)).status).toBe(
      400,
    );
    expect((await request(app).get('/api/admin/bitacora').set(comoOperador)).status).toBe(403);
    expect((await request(app).get('/api/admin/bitacora')).status).toBe(401);
  });
});
