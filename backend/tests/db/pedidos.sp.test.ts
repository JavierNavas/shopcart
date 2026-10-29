import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { comprar } from '../helpers/compra.js';

// RF-07: ciclo de vida del pedido, cancelación con reintegro y devoluciones parciales por línea.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let operador: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  operador = (await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario;
});

const entero = (value: number | null) => ({ type: sql.Int, value });

interface Historial {
  EstadoAnterior: string | null;
  EstadoNuevo: string;
  IDUsuario: number | null;
  NombreUsuario: string | null;
  Comentario: string | null;
}
interface Devolucion {
  IDDevolucion: number;
  MontoReintegro: number;
  Lineas: { IDPedidoDetalle: number; Cantidad: number; MontoReintegro: number }[];
}
interface Detalle {
  IDPedido: number;
  Estado: string;
  Total: number;
  Lineas: string;
  Historial: string;
  Devoluciones: string | null;
  Cliente: string;
}

async function fila(sp: string, params: Record<string, { type: sql.ISqlType | (() => sql.ISqlType); value: unknown }>) {
  const { recordset } = await ejecutarSp<Detalle>(app, sp, params);
  const d = recordset[0];
  if (!d) throw new Error(`${sp} no devolvió el pedido`);
  return {
    ...d,
    lineas: JSON.parse(d.Lineas) as { IDPedidoDetalle: number; Cantidad: number; CantidadDevuelta: number }[],
    historial: JSON.parse(d.Historial) as Historial[],
    devoluciones: JSON.parse(d.Devoluciones ?? '[]') as Devolucion[],
  };
}

const obtener = (quien: number, idPedido: number) =>
  fila('dbo.SP_Pedidos_Obtener', { IDUsuarioAccion: entero(quien), IDPedido: entero(idPedido) });

const cambiar = (quien: number, idPedido: number, estado: string, comentario: string | null = null) =>
  fila('dbo.SP_Pedidos_CambiarEstado', {
    IDUsuarioAccion: entero(quien),
    IDPedido: entero(idPedido),
    Estado: { type: sql.VarChar(20), value: estado },
    Comentario: { type: sql.NVarChar(250), value: comentario },
  });

const devolver = (
  quien: number,
  idPedido: number,
  lineas: { IDPedidoDetalle: number; Cantidad: number }[],
  motivo = 'Talla incorrecta',
) =>
  fila('dbo.SP_Pedidos_RegistrarDevolucion', {
    IDUsuarioAccion: entero(quien),
    IDPedido: entero(idPedido),
    Motivo: { type: sql.NVarChar(250), value: motivo },
    Lineas: { type: sql.NVarChar(sql.MAX), value: JSON.stringify(lineas) },
  });

async function entregar(idPedido: number) {
  for (const estado of ['EnPreparacion', 'Despachado', 'Entregado']) await cambiar(operador, idPedido, estado);
}

async function consulta<T>(texto: string, id: number): Promise<T[]> {
  return (await admin.request().input('id', id).query<T>(texto)).recordset;
}
const fisica = async (idVariante: number) =>
  (
    await consulta<{ n: number }>('SELECT ExistenciaFisica AS n FROM dbo.Variantes WHERE IDVariante = @id', idVariante)
  )[0]?.n;
const kardex = (idPedido: number) =>
  consulta<{ Codigo: string; Cantidad: number }>(
    `SELECT t.Codigo, k.Cantidad FROM dbo.Kardex AS k JOIN dbo.TiposMovimiento AS t ON t.IDTipoMovimiento = k.IDTipoMovimiento
     WHERE k.IDPedido = @id ORDER BY k.IDKardex`,
    idPedido,
  );

describe('FR-603: ciclo de vida con historial', () => {
  it('el operador lleva el pedido hasta entregado; cada cambio queda con usuario, estados y comentario', async () => {
    const { idPedido } = await comprar(app, admin);
    await cambiar(operador, idPedido, 'EnPreparacion', 'Armando el paquete');
    await cambiar(operador, idPedido, 'Despachado');
    const entregado = await cambiar(operador, idPedido, 'Entregado');

    expect(entregado.Estado).toBe('Entregado');
    expect(entregado.historial.map((h) => [h.EstadoAnterior, h.EstadoNuevo])).toEqual([
      [null, 'PendientePago'],
      ['PendientePago', 'Pagado'],
      ['Pagado', 'EnPreparacion'],
      ['EnPreparacion', 'Despachado'],
      ['Despachado', 'Entregado'],
    ]);
    expect(entregado.historial[2]).toMatchObject({
      IDUsuario: operador,
      NombreUsuario: expect.any(String),
      Comentario: 'Armando el paquete',
    });
    expect(entregado.historial[1]?.IDUsuario).toBeNull();
    const bitacora = await consulta<{ n: number }>(
      "SELECT COUNT(*) AS n FROM dbo.Bitacora WHERE Modulo = 'Pedidos' AND Accion = 'CAMBIAR_ESTADO' AND IDEntidad = @id",
      idPedido,
    );
    expect(bitacora[0]?.n).toBe(3);
  });

  it('rechaza transiciones que no existen y roles sin permiso', async () => {
    const { idPedido, idUsuario } = await comprar(app, admin);
    await esperarErrorSql(cambiar(operador, idPedido, 'Entregado'), 50301, 'TRANSICION_INVALIDA');
    await esperarErrorSql(cambiar(idUsuario, idPedido, 'EnPreparacion'), 50003, 'PERMISO_DENEGADO');
    await esperarErrorSql(cambiar(operador, idPedido, 'Devuelto'), 50301, 'TRANSICION_INVALIDA');
    await esperarErrorSql(cambiar(operador, idPedido, 'Inventado'), 50001, 'VALIDACION');
    expect((await obtener(operador, idPedido)).Estado).toBe('Pagado');
  });

  it('el pedido de otro cliente no existe para él', async () => {
    const { idPedido } = await comprar(app, admin);
    const otro = (await crearUsuarioDirecto(admin)).idUsuario;
    await esperarErrorSql(obtener(otro, idPedido), 50004, 'NO_ENCONTRADO');
    await esperarErrorSql(cambiar(otro, idPedido, 'Cancelado'), 50004, 'NO_ENCONTRADO');
  });
});

describe('FR-604: cancelar reintegra la existencia y libera el cupón', () => {
  it('el cliente cancela su pedido pagado: kardex CANCELACION y uso del cupón devuelto', async () => {
    const compra = await comprar(app, admin, { lineas: [{ precio: 100, cantidad: 3 }], descuentoMonto: 20 });
    const linea = compra.lineas[0];
    if (!linea) throw new Error('sin líneas');
    expect(await fisica(linea.idVariante)).toBe(7);

    const cancelado = await cambiar(compra.idUsuario, compra.idPedido, 'Cancelado', 'Ya no lo necesito');
    expect(cancelado.Estado).toBe('Cancelado');
    expect(await fisica(linea.idVariante)).toBe(10);
    expect(await kardex(compra.idPedido)).toEqual([
      { Codigo: 'VENTA', Cantidad: -3 },
      { Codigo: 'CANCELACION', Cantidad: 3 },
    ]);
    const cupon = await consulta<{ UsosActuales: number; Liberado: number }>(
      `SELECT c.UsosActuales, IIF(u.LiberadoEn IS NULL, 0, 1) AS Liberado
       FROM dbo.Cupones AS c JOIN dbo.CuponUsos AS u ON u.IDCupon = c.IDCupon WHERE u.IDPedido = @id`,
      compra.idPedido,
    );
    expect(cupon).toEqual([{ UsosActuales: 0, Liberado: 1 }]);

    await esperarErrorSql(cambiar(compra.idUsuario, compra.idPedido, 'Cancelado'), 50301, 'TRANSICION_INVALIDA');
  });

  it('desde despachado nadie cancela; el cliente tampoco en preparación', async () => {
    const { idPedido, idUsuario } = await comprar(app, admin);
    await cambiar(operador, idPedido, 'EnPreparacion');
    await esperarErrorSql(cambiar(idUsuario, idPedido, 'Cancelado'), 50003, 'PERMISO_DENEGADO');
    await cambiar(operador, idPedido, 'Despachado');
    await esperarErrorSql(cambiar(operador, idPedido, 'Cancelado'), 50301, 'TRANSICION_INVALIDA');
  });
});

describe('FR-605: devoluciones parciales por línea', () => {
  it('parcial y luego total: kardex DEVOLUCION, reintegro prorrateado que cuadra al centavo y estados', async () => {
    // Líneas de Q300 y Q100 con Q40 de descuento repartido → 270 y 90.
    const compra = await comprar(app, admin, {
      lineas: [
        { precio: 100, cantidad: 3 },
        { precio: 100, cantidad: 1 },
      ],
      descuentoMonto: 40,
    });
    await entregar(compra.idPedido);
    const [triple, simple] = [...compra.lineas].sort((a, b) => b.cantidad - a.cantidad);
    if (!triple || !simple) throw new Error('sin líneas');
    expect([triple.totalLinea, simple.totalLinea]).toEqual([270, 90]);

    const parcial = await devolver(operador, compra.idPedido, [
      { IDPedidoDetalle: triple.idPedidoDetalle, Cantidad: 1 },
    ]);
    expect(parcial.Estado).toBe('DevueltoParcial');
    expect(parcial.devoluciones).toEqual([
      expect.objectContaining({
        MontoReintegro: 90,
        Lineas: [{ IDPedidoDetalle: triple.idPedidoDetalle, Cantidad: 1, MontoReintegro: 90 }],
      }),
    ]);
    expect(parcial.lineas.find((l) => l.IDPedidoDetalle === triple.idPedidoDetalle)?.CantidadDevuelta).toBe(1);

    const total = await devolver(operador, compra.idPedido, [
      { IDPedidoDetalle: triple.idPedidoDetalle, Cantidad: 2 },
      { IDPedidoDetalle: simple.idPedidoDetalle, Cantidad: 1 },
    ]);
    expect(total.Estado).toBe('Devuelto');
    expect(total.devoluciones.reduce((s, d) => s + d.MontoReintegro, 0)).toBeCloseTo(360, 2);
    expect(await fisica(triple.idVariante)).toBe(10);
    expect(
      (await kardex(compra.idPedido))
        .filter((k) => k.Codigo === 'DEVOLUCION')
        .map((k) => k.Cantidad)
        .sort(),
    ).toEqual([1, 1, 2]);
    expect(total.historial.slice(-2).map((h) => h.EstadoNuevo)).toEqual(['DevueltoParcial', 'Devuelto']);
  });

  it('no deja devolver más de lo vendido, ni de un pedido no entregado, ni a un cliente', async () => {
    const compra = await comprar(app, admin, { lineas: [{ precio: 50, cantidad: 2 }] });
    const linea = compra.lineas[0];
    if (!linea) throw new Error('sin líneas');
    const una = [{ IDPedidoDetalle: linea.idPedidoDetalle, Cantidad: 1 }];

    await esperarErrorSql(devolver(operador, compra.idPedido, una), 50901, 'PEDIDO_NO_DEVOLVIBLE');
    await entregar(compra.idPedido);
    await esperarErrorSql(devolver(compra.idUsuario, compra.idPedido, una), 50003, 'PERMISO_DENEGADO');
    await esperarErrorSql(
      devolver(operador, compra.idPedido, [{ IDPedidoDetalle: linea.idPedidoDetalle, Cantidad: 3 }]),
      50902,
      'DEVOLUCION_EXCEDIDA',
    );

    const ajena = (await comprar(app, admin)).lineas[0];
    await esperarErrorSql(
      devolver(operador, compra.idPedido, [{ IDPedidoDetalle: ajena?.idPedidoDetalle ?? 0, Cantidad: 1 }]),
      50004,
      'NO_ENCONTRADO',
    );
    await esperarErrorSql(devolver(operador, compra.idPedido, una, '  '), 50001, 'VALIDACION');
  });

  it('dos devoluciones simultáneas de la misma línea nunca pasan de lo vendido', async () => {
    const compra = await comprar(app, admin, { lineas: [{ precio: 40, cantidad: 3 }] });
    await entregar(compra.idPedido);
    const linea = compra.lineas[0];
    if (!linea) throw new Error('sin líneas');

    const resultados = await Promise.allSettled(
      [1, 2].map(() => devolver(operador, compra.idPedido, [{ IDPedidoDetalle: linea.idPedidoDetalle, Cantidad: 2 }])),
    );
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await obtener(operador, compra.idPedido)).lineas[0]?.CantidadDevuelta).toBe(2);
    expect(await fisica(linea.idVariante)).toBe(9);
  });
});

describe('FR-601..602: listado y detalle', () => {
  it('el cliente ve solo sus pedidos; el operador filtra por estado y cliente', async () => {
    const a = await comprar(app, admin);
    await comprar(app, admin);
    const listar = (quien: number, filtros: { estado?: string; idCliente?: number } = {}) =>
      ejecutarSp<{ IDPedido: number; IDCliente: number; Estado: string; TotalFilas: number }>(
        app,
        'dbo.SP_Pedidos_Listar',
        {
          IDUsuarioAccion: entero(quien),
          Estado: { type: sql.VarChar(20), value: filtros.estado ?? null },
          IDCliente: entero(filtros.idCliente ?? null),
          Desde: { type: sql.DateTime2, value: null },
          Hasta: { type: sql.DateTime2, value: null },
          Pagina: entero(1),
          TamanoPagina: entero(50),
        },
      );

    const propios = (await listar(a.idUsuario)).recordset;
    expect(propios.map((p) => p.IDPedido)).toEqual([a.idPedido]);
    expect((await listar(a.idUsuario, { idCliente: 1 })).recordset.map((p) => p.IDPedido)).toEqual([a.idPedido]);

    const delCliente = (await listar(operador, { idCliente: a.idUsuario, estado: 'Pagado' })).recordset;
    expect(delCliente).toEqual([expect.objectContaining({ IDPedido: a.idPedido, Estado: 'Pagado', TotalFilas: 1 })]);
    expect((await listar(operador, { idCliente: a.idUsuario, estado: 'Entregado' })).recordset).toEqual([]);
  });

  it('el detalle incluye cliente, líneas e historial', async () => {
    const { idPedido, idUsuario } = await comprar(app, admin);
    const d = await obtener(idUsuario, idPedido);
    expect(JSON.parse(d.Cliente)).toMatchObject({ IDUsuario: idUsuario, Correo: expect.stringContaining('@') });
    expect(d.lineas).toHaveLength(1);
    expect(d.historial).toHaveLength(2);
    expect(d.devoluciones).toEqual([]);
  });
});
