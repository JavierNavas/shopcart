import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { pagarBody } from '../../src/modules/checkout/checkout.schemas.js';
import sql from 'mssql';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { crearVariante } from '../helpers/escenario.js';

// RF-06 por HTTP: /api/direcciones y /api/checkout (solo CLIENTE; el dueño sale del JWT).

const app = crearApp();

async function sesion(rol: 'CLIENTE' | 'OPERADOR' = 'CLIENTE') {
  const { idUsuario } = await crearUsuarioDirecto(await conexionAdmin(), { rol });
  return { Authorization: `Bearer ${firmarAccessToken(idUsuario, rol).accessToken}` };
}

const direccion = {
  nombreRecibe: 'Ana Pérez',
  linea1: '6a avenida 1-23',
  zona: 10,
  municipio: 'Guatemala',
  departamento: 'Guatemala',
  telefono: '55551234',
};

/** Cliente con 2 unidades a Q60 en el carrito y una dirección. */
async function clienteListo() {
  const cliente = await sesion();
  const { idVariante } = await crearVariante(await conexionAdmin(), { Precio: 60 });
  await request(app).post('/api/carrito/items').set(cliente).send({ idVariante, cantidad: 2 });
  const d = await request(app).post('/api/direcciones').set(cliente).send(direccion);
  expect(d.status).toBe(201);
  return { cliente, idVariante, idDireccion: d.body.direccion.idDireccion as number };
}

describe('tope de tiempo retenido sin pagar', () => {
  it('responde 429 con su motivo y deja la reserva vigente', async () => {
    const { cliente, idDireccion } = await clienteListo();
    const { checkout } = (await request(app).post('/api/checkout').set(cliente).send({ idDireccion })).body;
    await (
      await conexionAdmin()
    )
      .request()
      .input('id', sql.Int, checkout.idCheckout)
      .query(`UPDATE dbo.Checkouts SET CreadoEn = DATEADD(MINUTE, -61, SYSUTCDATETIME()) WHERE IDCheckout = @id`);

    const otra = await request(app).post('/api/checkout').set(cliente).send({ idDireccion });

    expect(otra.status).toBe(429);
    expect(otra.body.error.code).toBe('DEMASIADAS_RESERVAS');
    expect((await request(app).get(`/api/checkout/${checkout.idCheckout}`).set(cliente)).body.checkout.estado).toBe(
      'Activo',
    );
  });
});

describe('direcciones', () => {
  it('crea, lista, modifica y elimina; la de otro cliente responde 404', async () => {
    const cliente = await sesion();
    const creada = await request(app).post('/api/direcciones').set(cliente).send(direccion);
    expect(creada.body.direccion).toMatchObject({ ...direccion, linea2: null });
    const id = creada.body.direccion.idDireccion;

    expect((await request(app).get('/api/direcciones').set(cliente)).body.items).toHaveLength(1);
    const cambiada = await request(app)
      .put(`/api/direcciones/${id}`)
      .set(cliente)
      .send({ ...direccion, municipio: 'Mixco' });
    expect(cambiada.body.direccion.municipio).toBe('Mixco');

    const otro = await sesion();
    expect((await request(app).put(`/api/direcciones/${id}`).set(otro).send(direccion)).status).toBe(404);
    expect((await request(app).delete(`/api/direcciones/${id}`).set(otro)).status).toBe(404);

    expect((await request(app).delete(`/api/direcciones/${id}`).set(cliente)).status).toBe(204);
    expect((await request(app).get('/api/direcciones').set(cliente)).body.items).toEqual([]);
  });

  it('valida el teléfono y exige sesión de cliente', async () => {
    const cliente = await sesion();
    expect(
      (
        await request(app)
          .post('/api/direcciones')
          .set(cliente)
          .send({ ...direccion, telefono: 'abc' })
      ).status,
    ).toBe(400);
    expect((await request(app).get('/api/direcciones')).status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/direcciones')
          .set(await sesion('OPERADOR'))
      ).status,
    ).toBe(403);
  });
});

describe('checkout y pago', () => {
  it('inicia con reserva, paga una vez y la repetición devuelve el mismo pedido', async () => {
    const { cliente, idDireccion } = await clienteListo();
    const inicio = await request(app).post('/api/checkout').set(cliente).send({ idDireccion });
    expect(inicio.status).toBe(201);
    const { checkout } = inicio.body;
    expect(checkout).toMatchObject({
      estado: 'Activo',
      cupon: null,
      direccion: expect.objectContaining({ idDireccion, municipio: 'Guatemala' }),
      lineas: [expect.objectContaining({ cantidad: 2, precioUnitario: 60, totalLinea: 120 })],
      resumen: { subtotal: 120, descuento: 0, costoEnvio: 35, total: 155 },
    });
    expect(checkout.segundosRestantes).toBeGreaterThan(14 * 60);
    expect((await request(app).get(`/api/checkout/${checkout.idCheckout}`).set(cliente)).body.checkout.idCheckout).toBe(
      checkout.idCheckout,
    );

    const clave = randomUUID();
    const pago = () =>
      request(app)
        .post(`/api/checkout/${checkout.idCheckout}/pagar`)
        .set(cliente)
        .set('Idempotency-Key', clave)
        .send({ totalEsperado: 155, tarjeta: { ultimosDigitos: '4242' } });

    const primero = await pago();
    expect(primero.status).toBe(201);
    expect(primero.body.pedido).toMatchObject({
      numeroPedido: expect.stringMatching(/^SC-\d{8}$/),
      estado: 'Pagado',
      resumen: { subtotal: 120, descuento: 0, costoEnvio: 35, total: 155, iva: 16.61 },
    });

    const repetido = await pago();
    expect(repetido.status).toBe(200);
    expect(repetido.headers['idempotent-replayed']).toBe('true');
    expect(repetido.body.pedido.idPedido).toBe(primero.body.pedido.idPedido);
  });

  it('la clave es obligatoria y debe ser un UUID', async () => {
    const { cliente, idDireccion } = await clienteListo();
    const { checkout } = (await request(app).post('/api/checkout').set(cliente).send({ idDireccion })).body;
    const cuerpo = { totalEsperado: 155, tarjeta: { ultimosDigitos: '4242' } };

    expect(
      (await request(app).post(`/api/checkout/${checkout.idCheckout}/pagar`).set(cliente).send(cuerpo)).status,
    ).toBe(400);
    const mala = await request(app)
      .post(`/api/checkout/${checkout.idCheckout}/pagar`)
      .set(cliente)
      .set('Idempotency-Key', 'abc')
      .send(cuerpo);
    expect(mala.status).toBe(400);
  });

  it('pago rechazado → 402 sin pedido; checkout de otro cliente → 404; cancelar libera', async () => {
    const { cliente, idDireccion } = await clienteListo();
    const { checkout } = (await request(app).post('/api/checkout').set(cliente).send({ idDireccion })).body;

    const rechazado = await request(app)
      .post(`/api/checkout/${checkout.idCheckout}/pagar`)
      .set(cliente)
      .set('Idempotency-Key', randomUUID())
      .send({ totalEsperado: 155, tarjeta: { ultimosDigitos: '0000' } });
    expect([rechazado.status, rechazado.body.error.code]).toEqual([402, 'PAGO_RECHAZADO']);

    const otro = await sesion();
    expect((await request(app).get(`/api/checkout/${checkout.idCheckout}`).set(otro)).status).toBe(404);

    const cancelado = await request(app).delete(`/api/checkout/${checkout.idCheckout}`).set(cliente);
    expect(cancelado.body.checkout.estado).toBe('Cancelado');
  });

  it('carrito vacío → 422 y dirección ajena → 404', async () => {
    const cliente = await sesion();
    const { idDireccion } = (await request(app).post('/api/direcciones').set(cliente).send(direccion)).body.direccion;
    const vacio = await request(app).post('/api/checkout').set(cliente).send({ idDireccion });
    expect([vacio.status, vacio.body.error.code]).toEqual([422, 'CARRITO_VACIO']);

    const otro = await clienteListo();
    expect((await request(app).post('/api/checkout').set(otro.cliente).send({ idDireccion })).status).toBe(404);
  });
});

describe('validación del pago', () => {
  it('RF-06: acepta un total esperado de Q0.00 (la base admite pedidos sin cobro)', () => {
    expect(pagarBody.safeParse({ totalEsperado: 0, tarjeta: { ultimosDigitos: '4242' } }).success).toBe(true);
    expect(pagarBody.safeParse({ totalEsperado: -1, tarjeta: { ultimosDigitos: '4242' } }).success).toBe(false);
  });
});

describe('dirección de entrega del pedido', () => {
  const pagar = (cliente: Record<string, string>, idCheckout: number) =>
    request(app)
      .post(`/api/checkout/${idCheckout}/pagar`)
      .set(cliente)
      .set('Idempotency-Key', randomUUID())
      .send({ totalEsperado: 155, tarjeta: { ultimosDigitos: '4242' } });

  it('RF-06: el pedido conserva las referencias de la dirección', async () => {
    const { cliente, idDireccion } = await clienteListo();
    await request(app)
      .put(`/api/direcciones/${idDireccion}`)
      .set(cliente)
      .send({ ...direccion, referencias: 'Portón negro, segundo nivel' });
    const checkout = (await request(app).post('/api/checkout').set(cliente).send({ idDireccion })).body.checkout;

    const pago = await pagar(cliente, checkout.idCheckout);
    expect(pago.status).toBe(201);
    expect(pago.body.pedido.direccion.referencias).toBe('Portón negro, segundo nivel');
  });

  it('RF-06: si el cliente elimina la dirección después de iniciar el pago, no se crea el pedido (409)', async () => {
    const { cliente, idDireccion } = await clienteListo();
    const checkout = (await request(app).post('/api/checkout').set(cliente).send({ idDireccion })).body.checkout;
    expect((await request(app).delete(`/api/direcciones/${idDireccion}`).set(cliente)).status).toBe(204);

    const pago = await pagar(cliente, checkout.idCheckout);
    expect(pago.status).toBe(409);
    expect(pago.body.error.code).toBe('CHECKOUT_DESACTUALIZADO');
    expect((await request(app).get('/api/pedidos').set(cliente)).body.items).toHaveLength(0);
  });
});
