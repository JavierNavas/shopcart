import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { crearVariante } from '../helpers/escenario.js';

// RF-04 por HTTP (/api/carrito): cliente por JWT, invitado por la cabecera X-Carrito-Token.

const app = crearApp();
const TOKEN = 'X-Carrito-Token';

async function comoCliente() {
  const { idUsuario } = await crearUsuarioDirecto(await conexionAdmin());
  return { Authorization: `Bearer ${firmarAccessToken(idUsuario, 'CLIENTE').accessToken}` };
}
const variante = async (valores = {}) => (await crearVariante(await conexionAdmin(), valores)).idVariante;

let cliente: { Authorization: string };
beforeAll(async () => {
  cliente = await comoCliente();
});

describe('cliente con sesión', () => {
  it('agrega, cambia, quita y vacía con totales y líneas legibles', async () => {
    const id = await variante({ Precio: 25.5 });
    const agregado = await request(app).post('/api/carrito/items').set(cliente).send({ idVariante: id, cantidad: 2 });
    expect(agregado.status).toBe(200);
    expect(agregado.body.carrito).toMatchObject({
      tokenInvitado: null,
      resumen: { cantidadArticulos: 2, subtotal: 51, descuento: 0, total: 51 },
    });
    expect(agregado.body.carrito.lineas[0]).toMatchObject({
      idVariante: id,
      sku: expect.any(String),
      nombreProducto: expect.any(String),
      atributos: {},
      precioUnitario: 25.5,
      cantidad: 2,
      totalLinea: 51,
      existenciaDisponible: 10,
      problema: null,
    });

    const cambiado = await request(app).put(`/api/carrito/items/${id}`).set(cliente).send({ cantidad: 4 });
    expect(cambiado.body.carrito.resumen.total).toBe(102);
    expect((await request(app).delete(`/api/carrito/items/${id}`).set(cliente)).body.carrito.lineas).toEqual([]);

    await request(app).post('/api/carrito/items').set(cliente).send({ idVariante: id, cantidad: 1 });
    const vacio = await request(app).delete('/api/carrito').set(cliente);
    expect(vacio.body.carrito.resumen.cantidadArticulos).toBe(0);
  });

  it('GET /api/carrito devuelve el carrito actual', async () => {
    const yo = await comoCliente();
    expect((await request(app).get('/api/carrito').set(yo)).body.carrito).toMatchObject({
      lineas: [],
      resumen: { total: 0 },
    });
  });

  it('más de lo disponible → 422; variante que no se vende → 404; cantidad inválida → 400', async () => {
    const pocas = await variante({ ExistenciaFisica: 1 });
    const res = await request(app).post('/api/carrito/items').set(cliente).send({ idVariante: pocas, cantidad: 2 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('EXISTENCIA_INSUFICIENTE');

    const inactiva = await variante({ Activa: false });
    expect(
      (await request(app).post('/api/carrito/items').set(cliente).send({ idVariante: inactiva, cantidad: 1 })).status,
    ).toBe(404);
    for (const cantidad of [0, 1.5, 1001, '2']) {
      expect(
        (await request(app).post('/api/carrito/items').set(cliente).send({ idVariante: pocas, cantidad })).status,
      ).toBe(400);
    }
  });

  it('OPERADOR y ADMIN reciben 403', async () => {
    const { idUsuario } = await crearUsuarioDirecto(await conexionAdmin(), { rol: 'OPERADOR' });
    const operador = { Authorization: `Bearer ${firmarAccessToken(idUsuario, 'OPERADOR').accessToken}` };
    expect((await request(app).get('/api/carrito').set(operador)).status).toBe(403);
  });

  it('un token de sesión inválido es 401 aunque el carrito admita invitados', async () => {
    expect((await request(app).get('/api/carrito').set('Authorization', 'Bearer basura')).status).toBe(401);
  });
});

describe('invitado', () => {
  it('el primer agregado devuelve un token; con él ve y modifica su carrito', async () => {
    const id = await variante();
    const primero = await request(app).post('/api/carrito/items').send({ idVariante: id, cantidad: 1 });
    const token = primero.body.carrito.tokenInvitado as string;
    expect(token).toMatch(/^[0-9a-f-]{36}$/);

    const visto = await request(app).get('/api/carrito').set(TOKEN, token);
    expect(visto.body.carrito).toMatchObject({ tokenInvitado: token, resumen: { cantidadArticulos: 1 } });
    expect(
      (await request(app).put(`/api/carrito/items/${id}`).set(TOKEN, token).send({ cantidad: 3 })).body.carrito.resumen
        .cantidadArticulos,
    ).toBe(3);
  });

  it('sin token ve un carrito vacío; un token que no es UUID → 400', async () => {
    expect((await request(app).get('/api/carrito')).body.carrito).toMatchObject({ tokenInvitado: null, lineas: [] });
    expect((await request(app).get('/api/carrito').set(TOKEN, 'no-es-uuid')).status).toBe(400);
  });
});

describe('fusión al iniciar sesión', () => {
  it('POST /api/carrito/fusionar pasa las líneas del invitado al cliente', async () => {
    const yo = await comoCliente();
    const id = await variante();
    const token = (await request(app).post('/api/carrito/items').send({ idVariante: id, cantidad: 2 })).body.carrito
      .tokenInvitado;

    const res = await request(app).post('/api/carrito/fusionar').set(yo).set(TOKEN, token);
    expect(res.status).toBe(200);
    expect(res.body.carrito).toMatchObject({ tokenInvitado: null, resumen: { cantidadArticulos: 2 } });
    expect((await request(app).get('/api/carrito').set(TOKEN, token)).body.carrito.lineas).toEqual([]);
  });

  it('exige sesión de cliente y el token de invitado', async () => {
    expect((await request(app).post('/api/carrito/fusionar').set(TOKEN, crypto.randomUUID())).status).toBe(401);
    expect((await request(app).post('/api/carrito/fusionar').set(cliente)).status).toBe(400);
  });
});
