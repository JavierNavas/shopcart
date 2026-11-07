import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql, type ParametroSp } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { comprar } from '../helpers/compra.js';
import { actualizar, crearVariante, insertar, type Valores } from '../helpers/escenario.js';

// RF-06: direcciones, checkout con reserva de 15 min y pago idempotente que crea el pedido en una sola transacción.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
});

const HORA = 3_600_000;
const entero = (value: number | null) => ({ type: sql.Int, value });

interface Direccion {
  IDDireccion: number;
  NombreRecibe: string;
  Municipio: string;
  Activa: boolean;
}
interface LineaCheckout {
  IDVariante: number;
  Cantidad: number;
  PrecioUnitario: number;
  DescuentoLinea: number;
  TotalLinea: number;
}
interface Checkout {
  IDCheckout: number;
  Estado: string;
  Subtotal: number;
  Descuento: number;
  CostoEnvio: number;
  Total: number;
  CodigoCupon: string | null;
  SegundosRestantes: number;
  Lineas: string;
  Direccion: string;
}
interface Pedido {
  IDPedido: number;
  NumeroPedido: string;
  Estado: string;
  Subtotal: number;
  Descuento: number;
  CostoEnvio: number;
  Total: number;
  IVA: number;
  Repetido: boolean;
  Lineas: string;
}

async function fila<T>(sp: string, params: Record<string, ParametroSp>): Promise<T> {
  const { recordset } = await ejecutarSp<T>(app, sp, params);
  const primera = recordset[0];
  if (!primera) throw new Error(`${sp} no devolvió resultado`);
  return primera;
}

const datosDireccion = (extra: Valores = {}) => ({
  NombreRecibe: { type: sql.NVarChar(150), value: 'Ana Pérez' },
  Linea1: { type: sql.NVarChar(200), value: '6a avenida 1-23' },
  Linea2: { type: sql.NVarChar(200), value: null },
  Zona: { type: sql.TinyInt, value: 10 },
  Municipio: { type: sql.NVarChar(80), value: 'Guatemala' },
  Departamento: { type: sql.NVarChar(50), value: 'Guatemala' },
  Telefono: { type: sql.VarChar(20), value: '55551234' },
  Referencias: { type: sql.NVarChar(250), value: null },
  ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { type: sql.NVarChar(200), value: v }])),
});

const crearDireccion = (idUsuario: number, extra: Valores = {}) =>
  fila<Direccion>('dbo.SP_Clientes_CrearDireccion', { IDUsuario: entero(idUsuario), ...datosDireccion(extra) });

const agregar = (idUsuario: number, idVariante: number, cantidad: number) =>
  ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
    IDUsuario: entero(idUsuario),
    TokenInvitado: { type: sql.UniqueIdentifier, value: null },
    IDVariante: entero(idVariante),
    Cantidad: entero(cantidad),
  });

async function iniciar(idUsuario: number, idDireccion: number) {
  const c = await fila<Checkout>('dbo.SP_Checkout_Iniciar', {
    IDUsuario: entero(idUsuario),
    IDDireccion: entero(idDireccion),
  });
  return { ...c, lineas: JSON.parse(c.Lineas) as LineaCheckout[] };
}
const obtener = (idUsuario: number, idCheckout: number) =>
  fila<Checkout>('dbo.SP_Checkout_Obtener', { IDUsuario: entero(idUsuario), IDCheckout: entero(idCheckout) });
const cancelar = (idUsuario: number, idCheckout: number) =>
  fila<Checkout>('dbo.SP_Checkout_Cancelar', { IDUsuario: entero(idUsuario), IDCheckout: entero(idCheckout) });

async function pagar(idUsuario: number, idCheckout: number, total: number, clave = randomUUID(), digitos = '4242') {
  const p = await fila<Pedido>('dbo.SP_Pedidos_CrearPedido', {
    IDUsuario: entero(idUsuario),
    IDCheckout: entero(idCheckout),
    Clave: { type: sql.UniqueIdentifier, value: clave },
    TotalEsperado: { type: sql.Decimal(18, 2), value: total },
    UltimosDigitos: { type: sql.Char(4), value: digitos },
  });
  return { ...p, lineas: JSON.parse(p.Lineas) as LineaCheckout[] };
}

async function consulta<T>(texto: string, valores: Valores = {}): Promise<T[]> {
  const request = admin.request();
  for (const [k, v] of Object.entries(valores)) request.input(k, v);
  return (await request.query<T>(texto)).recordset;
}

const existencias = async (idVariante: number) =>
  (
    await consulta<{ Fisica: number; Reservada: number }>(
      'SELECT ExistenciaFisica AS Fisica, ExistenciaReservada AS Reservada FROM dbo.Variantes WHERE IDVariante = @id',
      { id: idVariante },
    )
  )[0];

const contar = async (tabla: string, columna: string, id: number) =>
  (await consulta<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.[${tabla}] WHERE [${columna}] = @id`, { id }))[0]?.n;

function crearCupon(valores: Valores = {}) {
  return insertar(admin, 'Cupones', {
    Codigo: `CK-${sufijo().toUpperCase()}`,
    Tipo: 'PORCENTAJE',
    Valor: 10,
    VigenteDesde: new Date(Date.now() - HORA),
    VigenteHasta: new Date(Date.now() + 24 * HORA),
    ...valores,
  });
}

const aplicarCupon = async (idUsuario: number, idCupon: number) => {
  const [c] = await consulta<{ Codigo: string }>('SELECT Codigo FROM dbo.Cupones WHERE IDCupon = @id', { id: idCupon });
  await ejecutarSp(app, 'dbo.SP_Carrito_AplicarCupon', {
    IDUsuario: entero(idUsuario),
    Codigo: { type: sql.VarChar(30), value: c?.Codigo },
  });
};

/** Cliente con dirección y `cantidad` unidades de una variante nueva en el carrito. */
async function clienteConCarrito(opciones: { precio?: number; existencia?: number; cantidad?: number } = {}) {
  const { idUsuario } = await crearUsuarioDirecto(admin);
  const variante = await crearVariante(admin, {
    Precio: opciones.precio ?? 100,
    ExistenciaFisica: opciones.existencia ?? 10,
  });
  await agregar(idUsuario, variante.idVariante, opciones.cantidad ?? 2);
  const { IDDireccion } = await crearDireccion(idUsuario);
  return { idUsuario, idDireccion: IDDireccion, ...variante };
}

describe('direcciones del cliente', () => {
  it('crea, lista, modifica y desactiva solo las propias', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const otro = (await crearUsuarioDirecto(admin)).idUsuario;
    const d = await crearDireccion(idUsuario);
    expect(d).toMatchObject({ NombreRecibe: 'Ana Pérez', Activa: true });

    const lista = (
      await ejecutarSp<Direccion>(app, 'dbo.SP_Clientes_ListarDirecciones', { IDUsuario: entero(idUsuario) })
    ).recordset;
    expect(lista.map((x) => x.IDDireccion)).toEqual([d.IDDireccion]);

    const cambiada = await fila<Direccion>('dbo.SP_Clientes_ActualizarDireccion', {
      IDUsuario: entero(idUsuario),
      IDDireccion: entero(d.IDDireccion),
      ...datosDireccion({ Municipio: 'Mixco' }),
    });
    expect(cambiada.Municipio).toBe('Mixco');

    const ajena = { IDUsuario: entero(otro), IDDireccion: entero(d.IDDireccion) };
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Clientes_ActualizarDireccion', { ...ajena, ...datosDireccion() }),
      50004,
      'NO_ENCONTRADO',
    );
    await esperarErrorSql(ejecutarSp(app, 'dbo.SP_Clientes_EliminarDireccion', ajena), 50004, 'NO_ENCONTRADO');

    await ejecutarSp(app, 'dbo.SP_Clientes_EliminarDireccion', {
      IDUsuario: entero(idUsuario),
      IDDireccion: entero(d.IDDireccion),
    });
    expect(
      (await ejecutarSp(app, 'dbo.SP_Clientes_ListarDirecciones', { IDUsuario: entero(idUsuario) })).recordset,
    ).toEqual([]);
  });

  it('valida los datos y solo los clientes tienen direcciones', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await esperarErrorSql(crearDireccion(idUsuario, { Telefono: 'abc' }), 50001, 'VALIDACION');
    const operador = (await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario;
    await esperarErrorSql(crearDireccion(operador), 50003, 'PERMISO_DENEGADO');
  });
});

describe('FR-501..505: iniciar checkout', () => {
  it('congela el carrito, reserva la existencia y calcula el envío', async () => {
    const c = await clienteConCarrito({ precio: 50, cantidad: 2 });
    const checkout = await iniciar(c.idUsuario, c.idDireccion);

    expect(checkout).toMatchObject({ Estado: 'Activo', Subtotal: 100, Descuento: 0, CostoEnvio: 35, Total: 135 });
    expect(checkout.SegundosRestantes).toBeGreaterThan(14 * 60);
    expect(checkout.lineas).toEqual([
      expect.objectContaining({
        IDVariante: c.idVariante,
        Cantidad: 2,
        PrecioUnitario: 50,
        DescuentoLinea: 0,
        TotalLinea: 100,
      }),
    ]);
    expect(JSON.parse(checkout.Direccion)).toMatchObject({ IDDireccion: c.idDireccion, NombreRecibe: 'Ana Pérez' });
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 2 });
  });

  it('envío gratis desde el monto configurado y descuento repartido entre las líneas', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const variantes = await Promise.all([1, 2, 3].map(() => crearVariante(admin, { Precio: 100 })));
    for (const v of variantes) await agregar(idUsuario, v.idVariante, 1);
    await aplicarCupon(idUsuario, await crearCupon({ Tipo: 'MONTO', Valor: 10 }));
    const { IDDireccion } = await crearDireccion(idUsuario);

    const checkout = await iniciar(idUsuario, IDDireccion);
    expect(checkout).toMatchObject({ Subtotal: 300, Descuento: 10, CostoEnvio: 0, Total: 290 });
    const descuentos = checkout.lineas.map((l) => l.DescuentoLinea);
    expect(descuentos.reduce((a, b) => a + b, 0)).toBeCloseTo(10, 2);
    expect([...descuentos].sort()).toEqual([3.33, 3.33, 3.34]);
  });

  it('rechaza carrito vacío, dirección ajena, productos con problema y cupón que ya no aplica', async () => {
    const vacio = (await crearUsuarioDirecto(admin)).idUsuario;
    const { IDDireccion } = await crearDireccion(vacio);
    await esperarErrorSql(iniciar(vacio, IDDireccion), 50602, 'CARRITO_VACIO');

    const c = await clienteConCarrito();
    const ajena = await crearDireccion((await crearUsuarioDirecto(admin)).idUsuario);
    await esperarErrorSql(iniciar(c.idUsuario, ajena.IDDireccion), 50004, 'NO_ENCONTRADO');

    await actualizar(admin, 'Variantes', 'IDVariante', c.idVariante, { Activa: false });
    await esperarErrorSql(iniciar(c.idUsuario, c.idDireccion), 50808, 'CARRITO_CON_PROBLEMAS');

    const conCupon = await clienteConCarrito({ precio: 100, cantidad: 1 });
    const idCupon = await crearCupon({ MontoMinimo: 50 });
    await aplicarCupon(conCupon.idUsuario, idCupon);
    await actualizar(admin, 'Cupones', 'IDCupon', idCupon, { MontoMinimo: 500 });
    await esperarErrorSql(iniciar(conCupon.idUsuario, conCupon.idDireccion), 50706, 'CUPON_MONTO_MINIMO');
    expect(await existencias(conCupon.idVariante)).toEqual({ Fisica: 10, Reservada: 0 });
  });

  it('iniciar de nuevo reemplaza el checkout anterior sin reservar dos veces', async () => {
    const c = await clienteConCarrito({ cantidad: 3 });
    const primero = await iniciar(c.idUsuario, c.idDireccion);
    const segundo = await iniciar(c.idUsuario, c.idDireccion);

    expect(segundo.IDCheckout).not.toBe(primero.IDCheckout);
    expect((await obtener(c.idUsuario, primero.IDCheckout)).Estado).toBe('Cancelado');
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 3 });
  });

  it('cancelar libera la reserva; el checkout de otro cliente no existe para él', async () => {
    const c = await clienteConCarrito({ cantidad: 2 });
    const { IDCheckout } = await iniciar(c.idUsuario, c.idDireccion);
    const otro = (await crearUsuarioDirecto(admin)).idUsuario;
    await esperarErrorSql(obtener(otro, IDCheckout), 50004, 'NO_ENCONTRADO');
    await esperarErrorSql(cancelar(otro, IDCheckout), 50004, 'NO_ENCONTRADO');

    expect((await cancelar(c.idUsuario, IDCheckout)).Estado).toBe('Cancelado');
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 0 });
    await esperarErrorSql(cancelar(c.idUsuario, IDCheckout), 50806, 'CHECKOUT_NO_ACTIVO');
  });

  it('última unidad: dos clientes a la vez → solo uno la reserva, el otro recibe un mensaje claro', async () => {
    const variante = await crearVariante(admin, { ExistenciaFisica: 1 });
    const clientes = await Promise.all(
      [1, 2].map(async () => {
        const { idUsuario } = await crearUsuarioDirecto(admin);
        await agregar(idUsuario, variante.idVariante, 1);
        return { idUsuario, idDireccion: (await crearDireccion(idUsuario)).IDDireccion };
      }),
    );

    const resultados = await Promise.allSettled(clientes.map((c) => iniciar(c.idUsuario, c.idDireccion)));
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rechazo = resultados.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rechazo?.reason.message).toMatch(/^EXISTENCIA_INSUFICIENTE\|.*Producto/);
    expect(await existencias(variante.idVariante)).toEqual({ Fisica: 1, Reservada: 1 });
  });
});

describe('FR-506..507: pagar crea el pedido en una sola transacción', () => {
  it('pedido pagado con detalle congelado, kardex, uso de cupón, pago, historial y carrito convertido', async () => {
    const c = await clienteConCarrito({ precio: 80, cantidad: 2 });
    const idCupon = await crearCupon({ Tipo: 'MONTO', Valor: 30 });
    await aplicarCupon(c.idUsuario, idCupon);
    const checkout = await iniciar(c.idUsuario, c.idDireccion);
    await actualizar(admin, 'Variantes', 'IDVariante', c.idVariante, { Precio: 999 });

    const pedido = await pagar(c.idUsuario, checkout.IDCheckout, 165);
    expect(pedido).toMatchObject({
      Estado: 'Pagado',
      Subtotal: 160,
      Descuento: 30,
      CostoEnvio: 35,
      Total: 165,
      IVA: 17.68,
      Repetido: false,
    });
    expect(pedido.NumeroPedido).toMatch(/^SC-\d{8}$/);
    expect(pedido.lineas).toEqual([
      expect.objectContaining({ Cantidad: 2, PrecioUnitario: 80, DescuentoLinea: 30, TotalLinea: 130 }),
    ]);

    expect(await existencias(c.idVariante)).toEqual({ Fisica: 8, Reservada: 0 });
    const kardex = await consulta<{ Codigo: string; Cantidad: number }>(
      `SELECT t.Codigo, k.Cantidad FROM dbo.Kardex AS k JOIN dbo.TiposMovimiento AS t ON t.IDTipoMovimiento = k.IDTipoMovimiento
       WHERE k.IDPedido = @id`,
      { id: pedido.IDPedido },
    );
    expect(kardex).toEqual([{ Codigo: 'VENTA', Cantidad: -2 }]);
    expect(await contar('CuponUsos', 'IDPedido', pedido.IDPedido)).toBe(1);
    expect(
      (
        await consulta<{ UsosActuales: number }>('SELECT UsosActuales FROM dbo.Cupones WHERE IDCupon = @id', {
          id: idCupon,
        })
      )[0]?.UsosActuales,
    ).toBe(1);
    expect(
      await consulta('SELECT Monto, Resultado, UltimosDigitos FROM dbo.Pagos WHERE IDPedido = @id', {
        id: pedido.IDPedido,
      }),
    ).toEqual([{ Monto: 165, Resultado: 'Aprobado', UltimosDigitos: '4242' }]);
    const historial = await consulta<{ Anterior: string | null; Nuevo: string }>(
      `SELECT a.Codigo AS Anterior, n.Codigo AS Nuevo FROM dbo.PedidoHistorialEstados AS h
       LEFT JOIN dbo.EstadosPedido AS a ON a.IDEstadoPedido = h.IDEstadoAnterior
       JOIN dbo.EstadosPedido AS n ON n.IDEstadoPedido = h.IDEstadoNuevo
       WHERE h.IDPedido = @id ORDER BY h.IDPedidoHistorialEstado`,
      { id: pedido.IDPedido },
    );
    expect(historial).toEqual([
      { Anterior: null, Nuevo: 'PendientePago' },
      { Anterior: 'PendientePago', Nuevo: 'Pagado' },
    ]);
    expect((await obtener(c.idUsuario, checkout.IDCheckout)).Estado).toBe('Pagado');
    const carrito = await ejecutarSp<{ CantidadArticulos: number }>(app, 'dbo.SP_Carrito_Obtener', {
      IDUsuario: entero(c.idUsuario),
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
    });
    expect(carrito.recordset[0]?.CantidadArticulos).toBe(0);
    expect(await contar('Bitacora', 'IDEntidad', pedido.IDPedido)).toBeGreaterThanOrEqual(1);
  });

  it('rechaza total distinto, carrito cambiado, checkout ajeno y checkout vencido', async () => {
    const c = await clienteConCarrito({ precio: 50, cantidad: 2 });
    const { IDCheckout } = await iniciar(c.idUsuario, c.idDireccion);

    await esperarErrorSql(pagar(c.idUsuario, IDCheckout, 100), 50803, 'TOTAL_DISTINTO');
    const otro = (await crearUsuarioDirecto(admin)).idUsuario;
    await esperarErrorSql(pagar(otro, IDCheckout, 135), 50004, 'NO_ENCONTRADO');

    await agregar(c.idUsuario, c.idVariante, 1);
    // Cambiar el carrito libera la reserva: lo congelado ya no se puede pagar.
    await esperarErrorSql(pagar(c.idUsuario, IDCheckout, 135), 50806, 'CHECKOUT_NO_ACTIVO');

    const v = await clienteConCarrito();
    const vencido = await iniciar(v.idUsuario, v.idDireccion);
    await actualizar(admin, 'Checkouts', 'IDCheckout', vencido.IDCheckout, { ExpiraEn: new Date(Date.now() - 60_000) });
    await esperarErrorSql(pagar(v.idUsuario, vencido.IDCheckout, vencido.Total), 50802, 'CHECKOUT_VENCIDO');
    expect(await contar('Pedidos', 'IDCheckout', vencido.IDCheckout)).toBe(0);
  });

  it('atomicidad: si el cupón se agota al pagar, no queda nada del pedido y la reserva sigue', async () => {
    const idCupon = await crearCupon({ LimiteTotal: 1, LimitePorCliente: null });
    const clientes = await Promise.all(
      [1, 2].map(async () => {
        const c = await clienteConCarrito({ cantidad: 1 });
        await aplicarCupon(c.idUsuario, idCupon);
        return { ...c, checkout: await iniciar(c.idUsuario, c.idDireccion) };
      }),
    );

    const resultados = await Promise.allSettled(
      clientes.map((c) => pagar(c.idUsuario, c.checkout.IDCheckout, c.checkout.Total)),
    );
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const i = resultados.findIndex((r) => r.status === 'rejected');
    expect((resultados[i] as PromiseRejectedResult).reason.message).toMatch(/^CUPON_AGOTADO\|/);

    const perdedor = clientes[i];
    if (!perdedor) throw new Error('Se esperaba un pago rechazado');
    expect(await contar('Pedidos', 'IDCheckout', perdedor.checkout.IDCheckout)).toBe(0);
    expect(await contar('Kardex', 'IDVariante', perdedor.idVariante)).toBe(0);
    expect(await existencias(perdedor.idVariante)).toEqual({ Fisica: 10, Reservada: 1 });
    expect((await obtener(perdedor.idUsuario, perdedor.checkout.IDCheckout)).Estado).toBe('Activo');
  });
  it('clientes distintos pagando a la vez no se bloquean entre sí', async () => {
    // Cada pago valida la FK de su detalle contra su propio pedido, no contra los pedidos aún sin confirmar de otros.
    const compras = await Promise.allSettled(
      Array.from({ length: 8 }, () => comprar(app, admin, { lineas: [{ precio: 40, cantidad: 1 }] })),
    );
    expect(
      compras.filter((c) => c.status === 'rejected').map((c) => String((c as PromiseRejectedResult).reason)),
    ).toEqual([]);
  });
});

describe('FR-508..509: idempotencia del pago', () => {
  it('la misma clave devuelve el mismo pedido sin duplicar pedido ni cobro', async () => {
    const c = await clienteConCarrito();
    const { IDCheckout, Total } = await iniciar(c.idUsuario, c.idDireccion);
    const clave = randomUUID();

    const primero = await pagar(c.idUsuario, IDCheckout, Total, clave);
    const repetido = await pagar(c.idUsuario, IDCheckout, Total, clave);
    expect(repetido).toMatchObject({ IDPedido: primero.IDPedido, NumeroPedido: primero.NumeroPedido, Repetido: true });
    expect(await contar('Pedidos', 'IDCheckout', IDCheckout)).toBe(1);
    expect(await contar('Pagos', 'IDPedido', primero.IDPedido)).toBe(1);

    await esperarErrorSql(
      pagar(c.idUsuario, IDCheckout, Total, clave, '1111'),
      50021,
      'IDEMPOTENCIA_CONTENIDO_DISTINTO',
    );
    await esperarErrorSql(pagar(c.idUsuario, IDCheckout, Total), 50806, 'CHECKOUT_NO_ACTIVO');
  });

  it('doble clic: cinco solicitudes simultáneas con la misma clave → un solo pedido', async () => {
    const c = await clienteConCarrito();
    const { IDCheckout, Total } = await iniciar(c.idUsuario, c.idDireccion);
    const clave = randomUUID();

    const resultados = await Promise.allSettled(
      Array.from({ length: 5 }, () => pagar(c.idUsuario, IDCheckout, Total, clave)),
    );
    const pedidos = resultados.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof pagar>>> => r.status === 'fulfilled',
    );
    expect(new Set(pedidos.map((r) => r.value.IDPedido)).size).toBe(1);
    for (const r of resultados.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) {
      expect(r.reason.message).toMatch(/^IDEMPOTENCIA_EN_PROCESO\|/);
    }
    expect(await contar('Pedidos', 'IDCheckout', IDCheckout)).toBe(1);
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 8, Reservada: 0 });
  });

  it('pago rechazado: no crea pedido, la clave repite el rechazo y otra clave puede pagar', async () => {
    const c = await clienteConCarrito();
    const { IDCheckout, Total } = await iniciar(c.idUsuario, c.idDireccion);
    const clave = randomUUID();

    await esperarErrorSql(pagar(c.idUsuario, IDCheckout, Total, clave, '0000'), 50805, 'PAGO_RECHAZADO');
    await esperarErrorSql(pagar(c.idUsuario, IDCheckout, Total, clave, '0000'), 50805, 'PAGO_RECHAZADO');
    expect(await contar('Pedidos', 'IDCheckout', IDCheckout)).toBe(0);
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 2 });

    expect((await pagar(c.idUsuario, IDCheckout, Total)).Estado).toBe('Pagado');
  });
});

describe('FR-510: reservas vencidas se liberan solas', () => {
  it('el job marca vencidos los checkouts expirados y devuelve la existencia una sola vez', async () => {
    const c = await clienteConCarrito({ cantidad: 4 });
    const { IDCheckout } = await iniciar(c.idUsuario, c.idDireccion);
    await actualizar(admin, 'Checkouts', 'IDCheckout', IDCheckout, { ExpiraEn: new Date(Date.now() - 1000) });

    const { recordset } = await ejecutarSp<{ Liberados: number }>(app, 'dbo.SP_Checkout_LiberarReservasVencidas');
    expect(recordset[0]?.Liberados).toBeGreaterThanOrEqual(1);
    expect((await obtener(c.idUsuario, IDCheckout)).Estado).toBe('Vencido');
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 0 });

    await ejecutarSp(app, 'dbo.SP_Checkout_LiberarReservasVencidas');
    expect(await existencias(c.idVariante)).toEqual({ Fisica: 10, Reservada: 0 });
  });
});
