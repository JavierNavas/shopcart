import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { crearDireccion, crearVariante } from '../helpers/escenario.js';

// Lo reservado por un cliente cuenta a su favor; cambiar su carrito libera la reserva, porque lo congelado
// deja de coincidir. Para los demás clientes esas unidades siguen sin estar disponibles.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;

interface Linea {
  IDVariante: number;
  Cantidad: number;
  ExistenciaDisponible: number;
  Problema: string | null;
}
interface Carrito {
  IDCheckoutActivo: number | null;
  Lineas: string | null;
}

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
});

const entero = (value: number | null) => ({ type: sql.Int, value });
const sinToken = { type: sql.UniqueIdentifier, value: null };
const dueno = (idUsuario: number) => ({ IDUsuario: entero(idUsuario), TokenInvitado: sinToken });

const agregar = (idUsuario: number, idVariante: number, cantidad: number) =>
  ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
    ...dueno(idUsuario),
    IDVariante: entero(idVariante),
    Cantidad: entero(cantidad),
  });

async function carrito(idUsuario: number) {
  const { recordset } = await ejecutarSp<Carrito>(app, 'dbo.SP_Carrito_Obtener', dueno(idUsuario));
  const fila = recordset[0];
  if (!fila) throw new Error('sin carrito');
  return { ...fila, lineas: JSON.parse(fila.Lineas ?? '[]') as Linea[] };
}

async function reservar(idUsuario: number, idDireccion: number) {
  const { recordset } = await ejecutarSp<{ IDCheckout: number }>(app, 'dbo.SP_Checkout_Iniciar', {
    IDUsuario: entero(idUsuario),
    IDDireccion: entero(idDireccion),
  });
  const fila = recordset[0];
  if (!fila) throw new Error('sin checkout');
  return fila.IDCheckout;
}

async function estadoDe(idCheckout: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.Int, idCheckout)
    .query<{ Estado: string }>('SELECT Estado FROM dbo.Checkouts WHERE IDCheckout = @id');
  return recordset[0]?.Estado;
}

async function reservada(idVariante: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.Int, idVariante)
    .query<{ ExistenciaReservada: number }>('SELECT ExistenciaReservada FROM dbo.Variantes WHERE IDVariante = @id');
  return recordset[0]?.ExistenciaReservada;
}

/** Cliente que reservó todas las unidades de una variante. */
async function clienteConReserva(existencia = 2) {
  const { idVariante } = await crearVariante(admin, { ExistenciaFisica: existencia });
  const idUsuario = (await crearUsuarioDirecto(admin)).idUsuario;
  const idDireccion = await crearDireccion(admin, idUsuario);
  await agregar(idUsuario, idVariante, existencia);
  const idCheckout = await reservar(idUsuario, idDireccion);
  return { idVariante, idUsuario, idDireccion, idCheckout };
}

describe('reserva propia en el carrito', () => {
  it('no aparece como agotado lo que el cliente ya reservó', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();

    const visto = await carrito(idUsuario);

    expect(visto.IDCheckoutActivo).toBe(idCheckout);
    expect(visto.lineas).toEqual([expect.objectContaining({ ExistenciaDisponible: 2, Problema: null })]);
  });

  it('para otro cliente esas unidades siguen sin estar disponibles', async () => {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 2 });
    const [uno, otro] = [
      (await crearUsuarioDirecto(admin)).idUsuario,
      (await crearUsuarioDirecto(admin)).idUsuario,
    ] as [number, number];
    await agregar(uno, idVariante, 2);
    await agregar(otro, idVariante, 1);
    await reservar(uno, await crearDireccion(admin, uno));

    const visto = await carrito(otro);

    expect(visto.IDCheckoutActivo).toBeNull();
    expect(visto.lineas).toEqual([
      expect.objectContaining({ ExistenciaDisponible: 0, Problema: 'EXISTENCIA_INSUFICIENTE' }),
    ]);
    await esperarErrorSql(agregar(otro, idVariante, 1), 50601, 'EXISTENCIA_INSUFICIENTE');
  });

  it('una reserva vencida ya no se ofrece, aunque el job no la haya liberado', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();
    await admin
      .request()
      .input('id', sql.Int, idCheckout)
      .query('UPDATE dbo.Checkouts SET ExpiraEn = DATEADD(MINUTE, -1, SYSUTCDATETIME()) WHERE IDCheckout = @id');

    expect((await carrito(idUsuario)).IDCheckoutActivo).toBeNull();
  });
});

describe('cambiar el carrito libera la reserva', () => {
  const cambios: [string, (u: number, v: number) => Promise<unknown>][] = [
    [
      'cambiar la cantidad',
      (u, v) =>
        ejecutarSp(app, 'dbo.SP_Carrito_CambiarCantidad', { ...dueno(u), IDVariante: entero(v), Cantidad: entero(1) }),
    ],
    ['quitar el producto', (u, v) => ejecutarSp(app, 'dbo.SP_Carrito_QuitarItem', { ...dueno(u), IDVariante: entero(v) })],
    ['vaciar el carrito', (u) => ejecutarSp(app, 'dbo.SP_Carrito_Vaciar', dueno(u))],
  ];

  it.each(cambios)('%s', async (_nombre, cambiar) => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();

    await cambiar(idUsuario, idVariante);

    expect(await estadoDe(idCheckout)).toBe('Cancelado');
    expect(await reservada(idVariante)).toBe(0);
    expect((await carrito(idUsuario)).IDCheckoutActivo).toBeNull();
  });

  it('agregar otro producto también', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();
    const nueva = await crearVariante(admin, { ExistenciaFisica: 1 });

    await agregar(idUsuario, nueva.idVariante, 1);

    expect(await estadoDe(idCheckout)).toBe('Cancelado');
    expect(await reservada(idVariante)).toBe(0);
  });

  it('un cambio rechazado conserva la reserva', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();

    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Carrito_CambiarCantidad', {
        ...dueno(idUsuario),
        IDVariante: entero(idVariante),
        Cantidad: entero(3),
      }),
      50601,
      'EXISTENCIA_INSUFICIENTE',
    );

    expect(await estadoDe(idCheckout)).toBe('Activo');
    expect(await reservada(idVariante)).toBe(2);
  });

  it('iniciar el pago otra vez reemplaza la reserva sin perder unidades', async () => {
    const { idVariante, idUsuario, idDireccion, idCheckout } = await clienteConReserva();

    const nuevo = await reservar(idUsuario, idDireccion);

    expect(nuevo).not.toBe(idCheckout);
    expect(await estadoDe(idCheckout)).toBe('Cancelado');
    expect(await reservada(idVariante)).toBe(2);
  });
});

describe('límite de reservas sin pagar', () => {
  const LIMITE = 10;

  it('renovar sin pagar tiene un tope y no pierde la reserva vigente', async () => {
    const { idVariante, idUsuario, idDireccion } = await clienteConReserva();
    let ultima = 0;
    for (let i = 1; i < LIMITE; i += 1) ultima = await reservar(idUsuario, idDireccion);

    await esperarErrorSql(reservar(idUsuario, idDireccion), 50809, 'DEMASIADAS_RESERVAS');

    expect(await estadoDe(ultima)).toBe('Activo');
    expect(await reservada(idVariante)).toBe(2);
  });

  it('las reservas de hace más de una hora ya no cuentan', async () => {
    const { idUsuario, idDireccion } = await clienteConReserva();
    for (let i = 1; i < LIMITE; i += 1) await reservar(idUsuario, idDireccion);
    await admin
      .request()
      .input('id', sql.Int, idUsuario)
      .query('UPDATE dbo.Checkouts SET CreadoEn = DATEADD(MINUTE, -61, CreadoEn) WHERE IDUsuario = @id');

    await expect(reservar(idUsuario, idDireccion)).resolves.toBeGreaterThan(0);
  });
});
