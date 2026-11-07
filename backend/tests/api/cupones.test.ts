import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { crearVariante } from '../helpers/escenario.js';

// RF-05 por HTTP: gestión en /api/admin/cupones (ADMIN) y aplicación en /api/carrito/cupon (CLIENTE).

const app = crearApp();
const HORA = 3_600_000;
let comoAdmin: { Authorization: string };

async function sesion(rol: 'CLIENTE' | 'OPERADOR' | 'ADMIN') {
  const { idUsuario } = await crearUsuarioDirecto(await conexionAdmin(), { rol });
  return { Authorization: `Bearer ${firmarAccessToken(idUsuario, rol).accessToken}` };
}

beforeAll(async () => {
  comoAdmin = await sesion('ADMIN');
});

const datos = (extra: object = {}) => ({
  codigo: `api-${sufijo()}`,
  descripcion: 'Promo de prueba',
  tipo: 'PORCENTAJE',
  valor: 10,
  vigenteDesde: new Date(Date.now() - HORA).toISOString(),
  vigenteHasta: new Date(Date.now() + 24 * HORA).toISOString(),
  montoMinimo: 0,
  limiteTotal: null,
  limitePorCliente: 1,
  idCategoria: null,
  ...extra,
});

async function crear(extra: object = {}) {
  const res = await request(app).post('/api/admin/cupones').set(comoAdmin).send(datos(extra));
  expect(res.status).toBe(201);
  return res.body.cupon as { idCupon: number; codigo: string };
}

describe('gestión de cupones (ADMIN)', () => {
  it('crea, consulta, lista, modifica y elimina', async () => {
    const cupon = await crear();
    expect(cupon).toMatchObject({
      codigo: expect.stringMatching(/^API-/),
      tipo: 'PORCENTAJE',
      valor: 10,
      estado: 'VIGENTE',
      usosActuales: 0,
    });

    expect((await request(app).get(`/api/admin/cupones/${cupon.idCupon}`).set(comoAdmin)).body.cupon.codigo).toBe(
      cupon.codigo,
    );
    const lista = await request(app).get('/api/admin/cupones').query({ q: cupon.codigo }).set(comoAdmin);
    expect(lista.body).toMatchObject({ total: 1, items: [expect.objectContaining({ idCupon: cupon.idCupon })] });

    const sinCodigo: Record<string, unknown> = { ...datos({ valor: 25, activo: false }), versionEdicion: 1 };
    delete sinCodigo.codigo;
    const cambiado = await request(app).put(`/api/admin/cupones/${cupon.idCupon}`).set(comoAdmin).send(sinCodigo);
    expect(cambiado.body.cupon).toMatchObject({ valor: 25, activo: false, estado: 'INACTIVO', versionEdicion: 2 });
    const viejo = await request(app).put(`/api/admin/cupones/${cupon.idCupon}`).set(comoAdmin).send(sinCodigo);
    expect(viejo.status).toBe(409);
    expect(viejo.body.error.code).toBe('EDICION_DESACTUALIZADA');

    expect((await request(app).delete(`/api/admin/cupones/${cupon.idCupon}`).set(comoAdmin)).body).toEqual({
      accion: 'ELIMINADO',
    });
    expect((await request(app).get(`/api/admin/cupones/${cupon.idCupon}`).set(comoAdmin)).status).toBe(404);
  });

  it.each([
    ['porcentaje sobre 100', { valor: 150 }],
    ['vigencia invertida', { vigenteHasta: new Date(Date.now() - 2 * HORA).toISOString() }],
    ['fecha sin zona horaria', { vigenteDesde: '2026-11-01T10:00:00' }],
    ['código con espacios', { codigo: 'DOS PALABRAS' }],
    ['monto con 3 decimales', { tipo: 'MONTO', valor: 10.555 }],
  ])('valida %s → 400', async (_caso, extra) => {
    expect((await request(app).post('/api/admin/cupones').set(comoAdmin).send(datos(extra))).status).toBe(400);
  });

  it('código repetido → 409; OPERADOR → 403', async () => {
    const { codigo } = await crear();
    const repetido = await request(app).post('/api/admin/cupones').set(comoAdmin).send(datos({ codigo }));
    expect(repetido.status).toBe(409);
    expect(repetido.body.error.code).toBe('CUPON_DUPLICADO');
    expect(
      (
        await request(app)
          .get('/api/admin/cupones')
          .set(await sesion('OPERADOR'))
      ).status,
    ).toBe(403);
  });
});

describe('cupón en el carrito (CLIENTE)', () => {
  it('aplica, muestra el descuento y lo quita', async () => {
    const cliente = await sesion('CLIENTE');
    const { idVariante } = await crearVariante(await conexionAdmin(), { Precio: 80 });
    await request(app).post('/api/carrito/items').set(cliente).send({ idVariante, cantidad: 2 });
    const { codigo } = await crear({ tipo: 'MONTO', valor: 30 });

    const aplicado = await request(app).post('/api/carrito/cupon').set(cliente).send({ codigo: codigo.toLowerCase() });
    expect(aplicado.status).toBe(200);
    expect(aplicado.body.carrito).toMatchObject({
      cupon: { codigo, problema: null },
      resumen: { subtotal: 160, descuento: 30, total: 130 },
    });

    const quitado = await request(app).delete('/api/carrito/cupon').set(cliente);
    expect(quitado.body.carrito).toMatchObject({ cupon: null, resumen: { descuento: 0, total: 160 } });
  });

  it('cada rechazo llega con su código y un mensaje claro', async () => {
    const cliente = await sesion('CLIENTE');
    const { idVariante } = await crearVariante(await conexionAdmin(), { Precio: 50 });
    await request(app).post('/api/carrito/items').set(cliente).send({ idVariante, cantidad: 1 });

    const minimo = await crear({ montoMinimo: 100 });
    const res = await request(app).post('/api/carrito/cupon').set(cliente).send({ codigo: minimo.codigo });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'CUPON_MONTO_MINIMO', message: expect.stringContaining('100') });

    const inexistente = await request(app).post('/api/carrito/cupon').set(cliente).send({ codigo: 'NADA-123' });
    expect([inexistente.status, inexistente.body.error.code]).toEqual([404, 'CUPON_INVALIDO']);

    const vencido = await crear({
      vigenteDesde: new Date(Date.now() - 2 * HORA).toISOString(),
      vigenteHasta: new Date(Date.now() - HORA).toISOString(),
    });
    expect(
      (await request(app).post('/api/carrito/cupon').set(cliente).send({ codigo: vencido.codigo })).body.error.code,
    ).toBe('CUPON_VENCIDO');
  });

  it('un invitado debe iniciar sesión para usar un cupón', async () => {
    const { codigo } = await crear();
    expect((await request(app).post('/api/carrito/cupon').send({ codigo })).status).toBe(401);
  });
});
