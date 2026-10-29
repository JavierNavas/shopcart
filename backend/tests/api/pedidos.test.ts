import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin, conexionApp } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { comprar } from '../helpers/compra.js';

// RF-07 por HTTP: /api/pedidos (cliente: los suyos; operador y admin: todos) y devoluciones.

const app = crearApp();
let app_: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let comoOperador: { Authorization: string };

const bearer = (idUsuario: number, rol: 'CLIENTE' | 'OPERADOR' | 'ADMIN') => ({
  Authorization: `Bearer ${firmarAccessToken(idUsuario, rol).accessToken}`,
});

beforeAll(async () => {
  [app_, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  comoOperador = bearer((await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario, 'OPERADOR');
});

const estado = (auth: Record<string, string>, idPedido: number, nuevo: string) =>
  request(app).post(`/api/pedidos/${idPedido}/estado`).set(auth).send({ estado: nuevo });

describe('pedidos del cliente', () => {
  it('lista y ve los suyos con historial; el de otro cliente responde 404', async () => {
    const compra = await comprar(app_, admin);
    const cliente = bearer(compra.idUsuario, 'CLIENTE');

    const lista = await request(app).get('/api/pedidos').set(cliente);
    expect(lista.body).toMatchObject({
      total: 1,
      items: [expect.objectContaining({ idPedido: compra.idPedido, estado: 'Pagado' })],
    });

    const detalle = await request(app).get(`/api/pedidos/${compra.idPedido}`).set(cliente);
    expect(detalle.body.pedido).toMatchObject({
      idPedido: compra.idPedido,
      numeroPedido: expect.stringMatching(/^SC-/),
      historial: [
        expect.objectContaining({ estadoAnterior: null, estadoNuevo: 'PendientePago' }),
        expect.objectContaining({ estadoAnterior: 'PendientePago', estadoNuevo: 'Pagado', usuario: null }),
      ],
      devoluciones: [],
    });

    const otro = bearer((await crearUsuarioDirecto(admin)).idUsuario, 'CLIENTE');
    expect((await request(app).get(`/api/pedidos/${compra.idPedido}`).set(otro)).status).toBe(404);
  });

  it('el cliente cancela su pedido pagado pero no puede avanzarlo', async () => {
    const compra = await comprar(app_, admin);
    const cliente = bearer(compra.idUsuario, 'CLIENTE');

    expect((await estado(cliente, compra.idPedido, 'EnPreparacion')).status).toBe(403);
    const cancelado = await estado(cliente, compra.idPedido, 'Cancelado');
    expect(cancelado.status).toBe(200);
    expect(cancelado.body.pedido.estado).toBe('Cancelado');
  });
});

describe('gestión de pedidos (operador)', () => {
  it('filtra, avanza estados, rechaza transiciones inválidas y registra devoluciones', async () => {
    const compra = await comprar(app_, admin, { lineas: [{ precio: 100, cantidad: 2 }] });
    const filtrada = await request(app)
      .get('/api/pedidos')
      .query({ idCliente: compra.idUsuario, estado: 'Pagado' })
      .set(comoOperador);
    expect(filtrada.body.items.map((p: { idPedido: number }) => p.idPedido)).toEqual([compra.idPedido]);

    const invalida = await estado(comoOperador, compra.idPedido, 'Entregado');
    expect([invalida.status, invalida.body.error.code]).toEqual([409, 'TRANSICION_INVALIDA']);

    for (const e of ['EnPreparacion', 'Despachado', 'Entregado'])
      expect((await estado(comoOperador, compra.idPedido, e)).status).toBe(200);

    const idPedidoDetalle = compra.lineas[0]?.idPedidoDetalle;
    const devolucion = await request(app)
      .post(`/api/pedidos/${compra.idPedido}/devoluciones`)
      .set(comoOperador)
      .send({ motivo: 'Llegó dañado', lineas: [{ idPedidoDetalle, cantidad: 1 }] });
    expect(devolucion.status).toBe(201);
    expect(devolucion.body.pedido).toMatchObject({
      estado: 'DevueltoParcial',
      devoluciones: [
        expect.objectContaining({
          motivo: 'Llegó dañado',
          montoReintegro: 100,
          lineas: [{ idPedidoDetalle, cantidad: 1, montoReintegro: 100 }],
        }),
      ],
    });

    const excedida = await request(app)
      .post(`/api/pedidos/${compra.idPedido}/devoluciones`)
      .set(comoOperador)
      .send({ motivo: 'Otra vez', lineas: [{ idPedidoDetalle, cantidad: 5 }] });
    expect([excedida.status, excedida.body.error.code]).toEqual([422, 'DEVOLUCION_EXCEDIDA']);
  });

  it('valida los datos y el cliente no registra devoluciones', async () => {
    const compra = await comprar(app_, admin);
    expect((await request(app).post(`/api/pedidos/${compra.idPedido}/estado`).set(comoOperador).send({})).status).toBe(
      400,
    );
    const vacia = await request(app)
      .post(`/api/pedidos/${compra.idPedido}/devoluciones`)
      .set(comoOperador)
      .send({ motivo: 'x', lineas: [] });
    expect(vacia.status).toBe(400);
    const cliente = bearer(compra.idUsuario, 'CLIENTE');
    const intento = await request(app)
      .post(`/api/pedidos/${compra.idPedido}/devoluciones`)
      .set(cliente)
      .send({ motivo: 'No me gustó', lineas: [{ idPedidoDetalle: compra.lineas[0]?.idPedidoDetalle, cantidad: 1 }] });
    expect(intento.status).toBe(403);
    expect((await request(app).get('/api/pedidos')).status).toBe(401);
  });
});
