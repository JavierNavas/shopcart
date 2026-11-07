import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { crearDireccion, crearVariante, insertar } from '../helpers/escenario.js';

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
  SegundosReserva: number | null;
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

const aplicarCupon = (idUsuario: number, codigo: string) =>
  ejecutarSp(app, 'dbo.SP_Carrito_AplicarCupon', {
    IDUsuario: entero(idUsuario),
    Codigo: { type: sql.VarChar(30), value: codigo },
  });

const quitarCupon = (idUsuario: number) =>
  ejecutarSp(app, 'dbo.SP_Carrito_QuitarCupon', { IDUsuario: entero(idUsuario) });

const cambiarCantidad = (idUsuario: number, idVariante: number, cantidad: number) =>
  ejecutarSp(app, 'dbo.SP_Carrito_CambiarCantidad', {
    ...dueno(idUsuario),
    IDVariante: entero(idVariante),
    Cantidad: entero(cantidad),
  });

async function cuponVigente() {
  const codigo = `RP-${sufijo().toUpperCase()}`;
  await insertar(admin, 'Cupones', {
    Codigo: codigo,
    Tipo: 'MONTO',
    Valor: 5,
    VigenteDesde: new Date(Date.now() - 3_600_000),
    VigenteHasta: new Date(Date.now() + 86_400_000),
  });
  return codigo;
}

/** Carrito de invitado con una unidad de la variante; devuelve su token. */
async function carritoInvitado(idVariante: number) {
  const { recordset } = await ejecutarSp<{ TokenInvitado: string }>(app, 'dbo.SP_Carrito_AgregarItem', {
    IDUsuario: entero(null),
    TokenInvitado: sinToken,
    IDVariante: entero(idVariante),
    Cantidad: entero(1),
  });
  const token = recordset[0]?.TokenInvitado;
  if (!token) throw new Error('sin token de invitado');
  return token;
}

const fusionar = (idUsuario: number, token: string) =>
  ejecutarSp(app, 'dbo.SP_Carrito_Fusionar', {
    IDUsuario: entero(idUsuario),
    TokenInvitado: { type: sql.UniqueIdentifier, value: token },
  });

/** Deja el checkout como si hubiera retenido las unidades `minutos` hasta este momento. */
const envejecer = (idCheckout: number, minutos: number) =>
  admin.request().input('id', sql.Int, idCheckout).input('minutos', sql.Int, minutos).query(`UPDATE dbo.Checkouts
            SET CreadoEn = DATEADD(MINUTE, -@minutos, SYSUTCDATETIME()), ExpiraEn = SYSUTCDATETIME()
            WHERE IDCheckout = @id`);

describe('reserva propia en el carrito', () => {
  it('no aparece como agotado lo que el cliente ya reservó', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();

    const visto = await carrito(idUsuario);

    expect(visto.IDCheckoutActivo).toBe(idCheckout);
    expect(visto.lineas).toEqual([expect.objectContaining({ ExistenciaDisponible: 2, Problema: null })]);
  });

  it('el carrito dice cuánto le queda a la reserva', async () => {
    const { idUsuario } = await clienteConReserva();

    const { SegundosReserva } = await carrito(idUsuario);

    expect(SegundosReserva).toBeGreaterThan(800);
    expect(SegundosReserva).toBeLessThanOrEqual(900);
  });

  it('consultar el checkout espera a un pago en curso: nunca lo muestra vencido si se está cobrando', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();
    await envejecer(idCheckout, 16);
    const pago = admin.transaction();
    await pago.begin();
    await pago
      .request()
      .input('id', sql.Int, idCheckout)
      .query("UPDATE dbo.Checkouts SET Estado = 'Pagado' WHERE IDCheckout = @id");

    let respondio = false;
    const consulta = ejecutarSp<{ Estado: string }>(app, 'dbo.SP_Checkout_Obtener', {
      IDUsuario: entero(idUsuario),
      IDCheckout: entero(idCheckout),
    }).then((r) => {
      respondio = true;
      return r;
    });
    await new Promise((resolver) => setTimeout(resolver, 500));
    const antesDeConfirmar = respondio;
    await pago.commit();
    const { recordset } = await consulta;

    expect(antesDeConfirmar).toBe(false);
    expect(recordset[0]?.Estado).toBe('Pagado');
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
    [
      'quitar el producto',
      (u, v) => ejecutarSp(app, 'dbo.SP_Carrito_QuitarItem', { ...dueno(u), IDVariante: entero(v) }),
    ],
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

  it('aplicar un cupón también', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();

    await aplicarCupon(idUsuario, await cuponVigente());

    expect(await estadoDe(idCheckout)).toBe('Cancelado');
    expect(await reservada(idVariante)).toBe(0);
  });

  it('quitar el cupón también', async () => {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 2 });
    const idUsuario = (await crearUsuarioDirecto(admin)).idUsuario;
    await agregar(idUsuario, idVariante, 2);
    await aplicarCupon(idUsuario, await cuponVigente());
    const idCheckout = await reservar(idUsuario, await crearDireccion(admin, idUsuario));

    await quitarCupon(idUsuario);

    expect(await estadoDe(idCheckout)).toBe('Cancelado');
    expect(await reservada(idVariante)).toBe(0);
  });

  it('fusionar un producto nuevo del invitado también', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();
    const nueva = await crearVariante(admin, { ExistenciaFisica: 1 });

    await fusionar(idUsuario, await carritoInvitado(nueva.idVariante));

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

describe('lo que no cambia el carrito conserva la reserva', () => {
  it('poner la misma cantidad', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();

    await cambiarCantidad(idUsuario, idVariante, 2);

    expect(await estadoDe(idCheckout)).toBe('Activo');
    expect(await reservada(idVariante)).toBe(2);
  });

  it('aplicar el mismo cupón', async () => {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 2 });
    const idUsuario = (await crearUsuarioDirecto(admin)).idUsuario;
    const codigo = await cuponVigente();
    await agregar(idUsuario, idVariante, 2);
    await aplicarCupon(idUsuario, codigo);
    const idCheckout = await reservar(idUsuario, await crearDireccion(admin, idUsuario));

    await aplicarCupon(idUsuario, codigo);

    expect(await estadoDe(idCheckout)).toBe('Activo');
  });

  it('quitar un cupón que no había', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();

    await quitarCupon(idUsuario);

    expect(await estadoDe(idCheckout)).toBe('Activo');
  });

  it('fusionar lo que ya no se vende', async () => {
    const { idUsuario, idCheckout } = await clienteConReserva();
    const retirada = await crearVariante(admin, { ExistenciaFisica: 1 });
    const token = await carritoInvitado(retirada.idVariante);
    await admin
      .request()
      .input('id', sql.Int, retirada.idVariante)
      .query('UPDATE dbo.Variantes SET Activa = 0 WHERE IDVariante = @id');

    await fusionar(idUsuario, token);

    expect(await estadoDe(idCheckout)).toBe('Activo');
    expect((await carrito(idUsuario)).lineas).toHaveLength(1);
  });

  it('fusionar un producto que ya tiene todo lo disponible reservado', async () => {
    const { idVariante, idUsuario, idCheckout } = await clienteConReserva();
    await admin
      .request()
      .input('id', sql.Int, idVariante)
      .query('UPDATE dbo.Variantes SET ExistenciaFisica = ExistenciaFisica + 1 WHERE IDVariante = @id');
    const invitado = await carritoInvitado(idVariante);
    await admin
      .request()
      .input('id', sql.Int, idVariante)
      .query('UPDATE dbo.Variantes SET ExistenciaFisica = ExistenciaFisica - 1 WHERE IDVariante = @id');

    await fusionar(idUsuario, invitado);

    expect(await estadoDe(idCheckout)).toBe('Activo');
    expect((await carrito(idUsuario)).lineas).toEqual([expect.objectContaining({ Cantidad: 2 })]);
  });
});

describe('tiempo retenido sin pagar', () => {
  it('editar el carrito muchas veces no bloquea al cliente', async () => {
    const { idVariante, idUsuario, idDireccion } = await clienteConReserva();

    for (let i = 0; i < 12; i += 1) {
      await cambiarCantidad(idUsuario, idVariante, i % 2 === 0 ? 1 : 2);
      await reservar(idUsuario, idDireccion);
    }

    expect(await reservada(idVariante)).toBeGreaterThan(0);
  });

  it('renovar al vencer se detiene al llegar a una hora retenida y conserva la reserva', async () => {
    const { idVariante, idUsuario, idDireccion, idCheckout } = await clienteConReserva();
    let ultima = idCheckout;
    await envejecer(ultima, 16);
    for (let i = 0; i < 3; i += 1) {
      ultima = await reservar(idUsuario, idDireccion);
      await envejecer(ultima, 16);
    }

    await esperarErrorSql(reservar(idUsuario, idDireccion), 50809, 'DEMASIADAS_RESERVAS');

    expect(await estadoDe(ultima)).toBe('Activo');
    expect(await reservada(idVariante)).toBe(2);
  });

  it('lo retenido hace más de 6 horas ya no cuenta', async () => {
    const { idUsuario, idDireccion, idCheckout } = await clienteConReserva();
    await admin.request().input('id', sql.Int, idCheckout)
      .query(`UPDATE dbo.Checkouts SET CreadoEn = DATEADD(HOUR, -7, SYSUTCDATETIME()),
                                       ExpiraEn = DATEADD(MINUTE, -359, SYSUTCDATETIME())
              WHERE IDCheckout = @id`);

    await expect(reservar(idUsuario, idDireccion)).resolves.toBeGreaterThan(0);
  });

  it('una reserva pagada no cuenta', async () => {
    const { idVariante, idUsuario, idDireccion, idCheckout } = await clienteConReserva();
    await envejecer(idCheckout, 61);
    await admin
      .request()
      .input('id', sql.Int, idCheckout)
      .query("UPDATE dbo.Checkouts SET Estado = 'Pagado' WHERE IDCheckout = @id");
    await admin
      .request()
      .input('id', sql.Int, idVariante)
      .query('UPDATE dbo.Variantes SET ExistenciaReservada = 0 WHERE IDVariante = @id');

    await expect(reservar(idUsuario, idDireccion)).resolves.toBeGreaterThan(0);
  });
});
