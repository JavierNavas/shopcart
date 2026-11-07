import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { crearVariante } from '../helpers/escenario.js';

// RF-03 por HTTP (/api/inventario, OPERADOR y ADMIN).

const app = crearApp();
let comoOperador: { Authorization: string };
let comoCliente: { Authorization: string };

beforeAll(async () => {
  const sa = await conexionAdmin();
  const operador = await crearUsuarioDirecto(sa, { rol: 'OPERADOR' });
  const cliente = await crearUsuarioDirecto(sa);
  comoOperador = { Authorization: `Bearer ${firmarAccessToken(operador.idUsuario, 'OPERADOR').accessToken}` };
  comoCliente = { Authorization: `Bearer ${firmarAccessToken(cliente.idUsuario, 'CLIENTE').accessToken}` };
});

async function varianteVacia() {
  return (await crearVariante(await conexionAdmin(), { ExistenciaFisica: 0 })).idVariante;
}

const entrada = (id: number, body: object) =>
  request(app).post(`/api/inventario/variantes/${id}/entradas`).set(comoOperador).send(body);
const ajuste = (id: number, body: object) =>
  request(app).post(`/api/inventario/variantes/${id}/ajustes`).set(comoOperador).send(body);

describe('movimientos', () => {
  it('registra una entrada y devuelve la existencia', async () => {
    const id = await varianteVacia();
    const res = await entrada(id, { cantidad: 10, motivo: 'Factura 55' });
    expect(res.status).toBe(201);
    expect(res.body.existencia).toMatchObject({
      idVariante: id,
      existenciaFisica: 10,
      existenciaReservada: 0,
      existenciaDisponible: 10,
    });
  });

  it('RF-03-AC2: el ajuste exige motivo y no deja la existencia en negativo', async () => {
    const id = await varianteVacia();
    await entrada(id, { cantidad: 2 });
    const sinMotivo = await ajuste(id, { cantidad: -1 });
    expect(sinMotivo.status).toBe(400);
    expect(JSON.stringify(sinMotivo.body.error.details)).toContain('motivo');

    const negativo = await ajuste(id, { cantidad: -3, motivo: 'Merma' });
    expect(negativo.status).toBe(422);
    expect(negativo.body.error.code).toBe('EXISTENCIA_INSUFICIENTE');

    const ok = await ajuste(id, { cantidad: -2, motivo: 'Merma' });
    expect(ok.status).toBe(201);
    expect(ok.body.existencia.existenciaFisica).toBe(0);
  });

  it.each([
    ['cantidad cero', { cantidad: 0 }],
    ['cantidad con decimales', { cantidad: 1.5 }],
    ['cantidad negativa en una entrada', { cantidad: -1 }],
  ])('entrada: valida %s → 400', async (_caso, body) => {
    expect((await entrada(await varianteVacia(), body)).status).toBe(400);
  });

  it('variante inexistente → 404; cliente → 403', async () => {
    expect((await entrada(2_000_000_000, { cantidad: 1 })).status).toBe(404);
    const res = await request(app).post(`/api/inventario/variantes/1/entradas`).set(comoCliente).send({ cantidad: 1 });
    expect(res.status).toBe(403);
  });
});

describe('consultas', () => {
  it('kardex paginado de una variante', async () => {
    const id = await varianteVacia();
    await entrada(id, { cantidad: 5 });
    await ajuste(id, { cantidad: -1, motivo: 'Conteo' });
    const res = await request(app)
      .get(`/api/inventario/variantes/${id}/kardex`)
      .query({ pageSize: 1 })
      .set(comoOperador);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 1, total: 2 });
    expect(res.body.items[0]).toMatchObject({
      tipo: 'AJUSTE_NEGATIVO',
      cantidad: -1,
      existenciaAnterior: 5,
      existenciaResultante: 4,
      motivo: 'Conteo',
      usuario: expect.stringContaining('@'),
    });
  });

  it('lista existencias con búsqueda y agotados', async () => {
    const { sku } = await crearVariante(await conexionAdmin(), { ExistenciaFisica: 0 });
    const res = await request(app)
      .get('/api/inventario/existencias')
      .query({ busqueda: sku, soloAgotados: true })
      .set(comoOperador);
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([expect.objectContaining({ sku, existenciaDisponible: 0 })]);
  });

  it('filtra por variante e informa si su producto sigue activo', async () => {
    const sa = await conexionAdmin();
    const { idVariante, idProducto } = await crearVariante(sa, { ExistenciaFisica: 3 });
    await crearVariante(sa, { ExistenciaFisica: 3 });
    await sa.request().input('id', idProducto).query('UPDATE dbo.Productos SET Activo = 0 WHERE IDProducto = @id');

    const res = await request(app)
      .get('/api/inventario/existencias')
      .query({ idVariante })
      .set(comoOperador);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items).toEqual([
      expect.objectContaining({ idVariante, activa: true, productoActivo: false }),
    ]);
  });

  it('RF-03-AC1: la verificación informa si el kardex cuadra', async () => {
    const res = await request(app).get('/api/inventario/verificacion').set(comoOperador);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ cuadra: expect.any(Boolean), diferencias: expect.any(Array) });
  });
});
