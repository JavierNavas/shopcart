import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin, conexionApp, ejecutarSp } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { comprar, type Compra } from '../helpers/compra.js';
import { crearDireccion, crearVariante } from '../helpers/escenario.js';
import { probarIdor } from '../helpers/idor.js';

// RF-01-AC1 transversal: un cliente (A) nunca ve ni cambia lo de otro cliente (B). Cada recurso de B con id
// en la ruta responde 404 a A (no 403: no se revela que existe) y queda igual. Quién es el cliente sale del
// token, nunca de lo que mande la petición.

const app = crearApp();
let app_: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let tokenDeA: string;
let idA: number;
let deB: { idUsuario: number; idDireccion: number; idCheckout: number; total: number; pedido: Compra };

const entero = (value: number | null) => ({ type: sql.Int, value });
const fila = async (consulta: string, id: number) =>
  (await admin.request().input('id', id).query(consulta)).recordset[0] as unknown;

beforeAll(async () => {
  [app_, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  idA = (await crearUsuarioDirecto(admin)).idUsuario;
  tokenDeA = firmarAccessToken(idA, 'CLIENTE').accessToken;

  // B tiene un pedido pagado y, además, un checkout activo con su reserva.
  const pedido = await comprar(app_, admin);
  const idUsuario = pedido.idUsuario;
  const { idVariante } = await crearVariante(admin, { Precio: 60 });
  await ejecutarSp(app_, 'dbo.SP_Carrito_AgregarItem', {
    IDUsuario: entero(idUsuario),
    TokenInvitado: { type: sql.UniqueIdentifier, value: null },
    IDVariante: entero(idVariante),
    Cantidad: entero(1),
  });
  const idDireccion = await crearDireccion(admin, idUsuario);
  const { recordset } = await ejecutarSp<{ IDCheckout: number; Total: number }>(app_, 'dbo.SP_Checkout_Iniciar', {
    IDUsuario: entero(idUsuario),
    IDDireccion: entero(idDireccion),
  });
  const checkout = recordset[0];
  if (!checkout) throw new Error('No se inició el checkout de B');
  deB = { idUsuario, idDireccion, idCheckout: checkout.IDCheckout, total: checkout.Total, pedido };
});

const direccionDeB = () => fila('SELECT * FROM dbo.Direcciones WHERE IDDireccion = @id', deB.idDireccion);
const checkoutDeB = () =>
  fila('SELECT Estado, Total, ExpiraEn FROM dbo.Checkouts WHERE IDCheckout = @id', deB.idCheckout);
const pedidoDeB = () =>
  fila('SELECT IDEstadoPedido, Total, ActualizadoEn FROM dbo.Pedidos WHERE IDPedido = @id', deB.pedido.idPedido);

describe('un cliente no alcanza los recursos de otro', () => {
  it('direcciones: modificar y eliminar la de otro → 404 y no cambia', async () => {
    const body = {
      nombreRecibe: 'Intruso',
      linea1: 'Otra calle 1-1',
      zona: 1,
      municipio: 'Guatemala',
      departamento: 'Guatemala',
      telefono: '55550000',
    };
    await probarIdor({
      app,
      metodo: 'put',
      rutaRecursoDeB: `/api/direcciones/${deB.idDireccion}`,
      tokenDeA,
      body,
      leerRecursoDeB: direccionDeB,
    });
    await probarIdor({
      app,
      metodo: 'delete',
      rutaRecursoDeB: `/api/direcciones/${deB.idDireccion}`,
      tokenDeA,
      leerRecursoDeB: direccionDeB,
    });
  });

  it('checkout: ver, cancelar y pagar el de otro → 404, sin liberar su reserva ni crear pedido', async () => {
    const ruta = `/api/checkout/${deB.idCheckout}`;
    await probarIdor({ app, metodo: 'get', rutaRecursoDeB: ruta, tokenDeA, leerRecursoDeB: checkoutDeB });
    await probarIdor({ app, metodo: 'delete', rutaRecursoDeB: ruta, tokenDeA, leerRecursoDeB: checkoutDeB });

    const antes = await checkoutDeB();
    const pago = await request(app)
      .post(`${ruta}/pagar`)
      .set('Authorization', `Bearer ${tokenDeA}`)
      .set('Idempotency-Key', randomUUID())
      .send({ totalEsperado: deB.total, tarjeta: { ultimosDigitos: '4242' } });
    expect([pago.status, pago.body.error.code]).toEqual([404, 'NO_ENCONTRADO']);
    expect(await checkoutDeB()).toEqual(antes);
    expect(await fila('SELECT COUNT(*) AS n FROM dbo.Pedidos WHERE IDCheckout = @id', deB.idCheckout)).toEqual({
      n: 0,
    });
  });

  it('pedidos: ver y cancelar el de otro → 404 y sigue igual', async () => {
    const ruta = `/api/pedidos/${deB.pedido.idPedido}`;
    await probarIdor({ app, metodo: 'get', rutaRecursoDeB: ruta, tokenDeA, leerRecursoDeB: pedidoDeB });
    await probarIdor({
      app,
      metodo: 'post',
      rutaRecursoDeB: `${ruta}/estado`,
      tokenDeA,
      body: { estado: 'Cancelado' },
      leerRecursoDeB: pedidoDeB,
    });
  });

  it('los filtros del request no cambian quién es el cliente', async () => {
    const lista = await request(app)
      .get('/api/pedidos')
      .query({ idCliente: deB.idUsuario })
      .set('Authorization', `Bearer ${tokenDeA}`);
    expect([lista.status, lista.body.total]).toEqual([200, 0]);

    const direcciones = await request(app).get('/api/direcciones').set('Authorization', `Bearer ${tokenDeA}`);
    expect(direcciones.body).toEqual({ items: [] });

    // Con sesión, el carrito es el del cliente aunque mande el token de un carrito de invitado ajeno.
    const { idVariante } = await crearVariante(admin);
    const invitado = await ejecutarSp<{ TokenInvitado: string }>(app_, 'dbo.SP_Carrito_AgregarItem', {
      IDUsuario: entero(null),
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
      IDVariante: entero(idVariante),
      Cantidad: entero(2),
    });
    const carrito = await request(app)
      .get('/api/carrito')
      .set('Authorization', `Bearer ${tokenDeA}`)
      .set('X-Carrito-Token', String(invitado.recordset[0]?.TokenInvitado));
    expect(carrito.status).toBe(200);
    expect(carrito.body.carrito).toMatchObject({ tokenInvitado: null, lineas: [] });
  });
});
