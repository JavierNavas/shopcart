import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { actualizar, crearPedido, crearVariante, versionEdicion } from '../helpers/escenario.js';

// RF-05: cupones (CRUD con bitácora), aplicación al carrito con rechazos específicos y consumo atómico.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  ({ idUsuario: idAdmin } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' }));
});

const HORA = 3_600_000;
const codigoUnico = () => `C${sufijo().toUpperCase()}`;

interface DatosCupon {
  Codigo?: string;
  Descripcion?: string | null;
  Tipo?: 'PORCENTAJE' | 'MONTO';
  Valor?: number;
  VigenteDesde?: Date;
  VigenteHasta?: Date;
  MontoMinimo?: number;
  LimiteTotal?: number | null;
  LimitePorCliente?: number | null;
  IDCategoria?: number | null;
}

interface CuponFila {
  IDCupon: number;
  Codigo: string;
  Tipo: string;
  Valor: number;
  UsosActuales: number;
  Activo: boolean;
  Estado: string;
  NombreCategoria: string | null;
}

function parametrosCupon(d: DatosCupon) {
  return {
    Descripcion: { type: sql.NVarChar(250), value: d.Descripcion ?? null },
    Tipo: { type: sql.VarChar(10), value: d.Tipo ?? 'PORCENTAJE' },
    Valor: { type: sql.Decimal(18, 2), value: d.Valor ?? 10 },
    VigenteDesde: { type: sql.DateTime2(3), value: d.VigenteDesde ?? new Date(Date.now() - HORA) },
    VigenteHasta: { type: sql.DateTime2(3), value: d.VigenteHasta ?? new Date(Date.now() + 24 * HORA) },
    MontoMinimo: { type: sql.Decimal(18, 2), value: d.MontoMinimo ?? 0 },
    LimiteTotal: { type: sql.Int, value: d.LimiteTotal ?? null },
    LimitePorCliente: { type: sql.Int, value: d.LimitePorCliente ?? null },
    IDCategoria: { type: sql.Int, value: d.IDCategoria ?? null },
  };
}

async function crearCupon(d: DatosCupon = {}, idAccion = idAdmin) {
  const { recordset } = await ejecutarSp<CuponFila>(app, 'dbo.SP_Cupones_Crear', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Codigo: { type: sql.VarChar(30), value: d.Codigo ?? codigoUnico() },
    ...parametrosCupon(d),
  });
  return recordset[0] as CuponFila;
}

async function actualizarCupon(idCupon: number, d: DatosCupon & { Activo?: boolean }) {
  const { recordset } = await ejecutarSp<CuponFila>(app, 'dbo.SP_Cupones_Actualizar', {
    IDUsuarioAccion: { type: sql.Int, value: idAdmin },
    IDCupon: { type: sql.Int, value: idCupon },
    ...parametrosCupon(d),
    Activo: { type: sql.Bit, value: d.Activo ?? true },
    VersionEdicion: { type: sql.Int, value: await versionEdicion(admin, 'Cupones', 'IDCupon', idCupon) },
  });
  return recordset[0] as CuponFila;
}

async function bitacora(idCupon: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.BigInt, idCupon)
    .query<{ Accion: string; ValorAnterior: string | null; ValorNuevo: string | null }>(
      "SELECT Accion, ValorAnterior, ValorNuevo FROM dbo.Bitacora WHERE Modulo = 'Cupones' AND Entidad = 'Cupon' AND IDEntidad = @id ORDER BY IDBitacora",
    );
  return recordset;
}

// ---- carrito ----
interface Carrito {
  Subtotal: number;
  Descuento: number;
  Total: number;
  CodigoCupon: string | null;
  ProblemaCupon: string | null;
}

const cliente = async () => (await crearUsuarioDirecto(admin)).idUsuario;

async function agregar(idUsuario: number, idVariante: number, cantidad = 1) {
  await ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    TokenInvitado: { type: sql.UniqueIdentifier, value: null },
    IDVariante: { type: sql.Int, value: idVariante },
    Cantidad: { type: sql.Int, value: cantidad },
  });
}

async function aplicar(idUsuario: number, codigo: string) {
  const { recordset } = await ejecutarSp<Carrito>(app, 'dbo.SP_Carrito_AplicarCupon', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    Codigo: { type: sql.VarChar(30), value: codigo },
  });
  return recordset[0] as Carrito;
}

async function verCarrito(idUsuario: number) {
  const { recordset } = await ejecutarSp<Carrito>(app, 'dbo.SP_Carrito_Obtener', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    TokenInvitado: { type: sql.UniqueIdentifier, value: null },
  });
  return recordset[0] as Carrito;
}

/** Cliente con un carrito de `precio` × `cantidad`. */
async function clienteConCarrito(precio = 100, cantidad = 1) {
  const idUsuario = await cliente();
  const variante = await crearVariante(admin, { Precio: precio, ExistenciaFisica: 50 });
  await agregar(idUsuario, variante.idVariante, cantidad);
  return { idUsuario, ...variante };
}

// ---- consumo (SP internos, se llaman dentro de una transacción como lo hará el checkout) ----
async function registrarUso(idCupon: number, idUsuario: number, idPedido: number, monto = 10) {
  await admin
    .request()
    .input('IDCupon', sql.Int, idCupon)
    .input('IDUsuario', sql.Int, idUsuario)
    .input('IDPedido', sql.Int, idPedido)
    .input('Monto', sql.Decimal(18, 2), monto).query(`BEGIN TRAN;
            EXEC dbo.SP_Cupones_RegistrarUso @IDCupon = @IDCupon, @IDUsuario = @IDUsuario, @IDPedido = @IDPedido, @MontoDescuento = @Monto;
            COMMIT;`);
}

async function liberarUso(idPedido: number) {
  await admin
    .request()
    .input('IDPedido', sql.Int, idPedido)
    .query('BEGIN TRAN; EXEC dbo.SP_Cupones_LiberarUso @IDPedido = @IDPedido; COMMIT;');
}

async function usos(idCupon: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.Int, idCupon)
    .query<{ UsosActuales: number }>('SELECT UsosActuales FROM dbo.Cupones WHERE IDCupon = @id');
  return recordset[0]?.UsosActuales;
}

describe('FR-401: CRUD de cupones', () => {
  it('crea con código en mayúsculas, estado VIGENTE y bitácora', async () => {
    const codigo = `bienvenida-${sufijo()}`;
    const cupon = await crearCupon({ Codigo: codigo, Tipo: 'MONTO', Valor: 25 });
    expect(cupon).toMatchObject({
      Codigo: codigo.toUpperCase(),
      Tipo: 'MONTO',
      Valor: 25,
      UsosActuales: 0,
      Activo: true,
      Estado: 'VIGENTE',
    });
    expect((await bitacora(cupon.IDCupon)).map((b) => b.Accion)).toEqual(['CREAR']);
  });

  it('código repetido → 50708; solo un ADMIN gestiona cupones', async () => {
    const { Codigo } = await crearCupon();
    await esperarErrorSql(crearCupon({ Codigo }), 50708, 'CUPON_DUPLICADO');
    const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' });
    await esperarErrorSql(crearCupon({}, idUsuario), 50003, 'PERMISO_DENEGADO');
  });

  it.each([
    ['porcentaje mayor que 100', { Tipo: 'PORCENTAJE' as const, Valor: 101 }],
    ['valor cero', { Valor: 0 }],
    ['vigencia invertida', { VigenteDesde: new Date(Date.now() + HORA), VigenteHasta: new Date() }],
    ['mínimo negativo', { MontoMinimo: -1 }],
    ['límite total cero', { LimiteTotal: 0 }],
    ['código con espacios', { Codigo: 'DOS PALABRAS' }],
    ['categoría inexistente', { IDCategoria: 2_000_000_000 }],
  ])('rechaza %s → 50001', async (_caso, datos) => {
    await esperarErrorSql(crearCupon(datos), 50001, 'VALIDACION');
  });

  it('actualiza con bitácora de antes y después; no deja el límite por debajo de lo usado', async () => {
    const cupon = await crearCupon({ Valor: 10, LimiteTotal: 5 });
    const cambiado = await actualizarCupon(cupon.IDCupon, { Valor: 15, LimiteTotal: 5, Activo: false });
    expect(cambiado).toMatchObject({ Valor: 15, Activo: false, Estado: 'INACTIVO' });
    const [, modificar] = await bitacora(cupon.IDCupon);
    expect(modificar?.Accion).toBe('MODIFICAR');
    expect(JSON.parse(modificar?.ValorAnterior ?? '{}')).toMatchObject({ Valor: 10 });
    expect(JSON.parse(modificar?.ValorNuevo ?? '{}')).toMatchObject({ Valor: 15 });

    await actualizarCupon(cupon.IDCupon, { LimiteTotal: 5 });
    for (const p of [await crearPedido(admin), await crearPedido(admin)])
      await registrarUso(cupon.IDCupon, p.idUsuario, p.idPedido);
    await esperarErrorSql(actualizarCupon(cupon.IDCupon, { LimiteTotal: 1 }), 50001, 'VALIDACION');
    expect((await actualizarCupon(cupon.IDCupon, { LimiteTotal: 2 })).UsosActuales).toBe(2);
  });

  it('el estado refleja programado, vencido y agotado', async () => {
    const futuro = await crearCupon({
      VigenteDesde: new Date(Date.now() + HORA),
      VigenteHasta: new Date(Date.now() + 2 * HORA),
    });
    const viejo = await crearCupon({
      VigenteDesde: new Date(Date.now() - 2 * HORA),
      VigenteHasta: new Date(Date.now() - HORA),
    });
    const agotado = await crearCupon({ LimiteTotal: 1 });
    const pedido = await crearPedido(admin);
    await registrarUso(agotado.IDCupon, pedido.idUsuario, pedido.idPedido);
    const { recordset } = await ejecutarSp<CuponFila>(app, 'dbo.SP_Cupones_Listar', {
      IDUsuarioAccion: { type: sql.Int, value: idAdmin },
      Texto: { type: sql.NVarChar(100), value: null },
      Activo: { type: sql.Bit, value: null },
      Pagina: { type: sql.Int, value: 1 },
      TamanoPagina: { type: sql.Int, value: 100 },
    });
    const estado = (id: number) => recordset.find((c) => c.IDCupon === id)?.Estado;
    expect([estado(futuro.IDCupon), estado(viejo.IDCupon), estado(agotado.IDCupon)]).toEqual([
      'PROGRAMADO',
      'VENCIDO',
      'AGOTADO',
    ]);
  });

  it('eliminar: sin usos se borra (y se quita de los carritos); con usos se desactiva', async () => {
    const libre = await crearCupon();
    const { idUsuario } = await clienteConCarrito();
    await aplicar(idUsuario, libre.Codigo);
    const borrar = (idCupon: number) =>
      ejecutarSp<{ Accion: string }>(app, 'dbo.SP_Cupones_Eliminar', {
        IDUsuarioAccion: { type: sql.Int, value: idAdmin },
        IDCupon: { type: sql.Int, value: idCupon },
      });
    expect((await borrar(libre.IDCupon)).recordset[0]?.Accion).toBe('ELIMINADO');
    expect((await verCarrito(idUsuario)).CodigoCupon).toBeNull();

    const usado = await crearCupon();
    const pedido = await crearPedido(admin);
    await registrarUso(usado.IDCupon, pedido.idUsuario, pedido.idPedido);
    expect((await borrar(usado.IDCupon)).recordset[0]?.Accion).toBe('DESACTIVADO');
    expect((await bitacora(usado.IDCupon)).map((b) => b.Accion)).toEqual(['CREAR', 'DESACTIVAR']);
  });
});

describe('FR-402 / FR-403: aplicar al carrito y calcular el descuento', () => {
  it('porcentaje sobre todo el carrito, redondeado a centavos', async () => {
    const { idUsuario } = await clienteConCarrito(33.33, 3);
    const cupon = await crearCupon({ Tipo: 'PORCENTAJE', Valor: 15 });
    expect(await aplicar(idUsuario, cupon.Codigo.toLowerCase())).toMatchObject({
      Subtotal: 99.99,
      Descuento: 15,
      Total: 84.99,
      CodigoCupon: cupon.Codigo,
      ProblemaCupon: null,
    });
  });

  it('RF-05-AC3: un monto fijo mayor que el carrito deja el total en 0, nunca negativo', async () => {
    const { idUsuario } = await clienteConCarrito(20);
    const cupon = await crearCupon({ Tipo: 'MONTO', Valor: 50 });
    expect(await aplicar(idUsuario, cupon.Codigo)).toMatchObject({ Subtotal: 20, Descuento: 20, Total: 0 });
  });

  it('cupón de categoría: descuenta solo esas líneas y el mínimo se mide contra ellas', async () => {
    const { idUsuario, idCategoria } = await clienteConCarrito(100);
    const otra = await crearVariante(admin, { Precio: 300 });
    await agregar(idUsuario, otra.idVariante);
    await esperarErrorSql(
      aplicar(idUsuario, (await crearCupon({ IDCategoria: idCategoria, MontoMinimo: 150 })).Codigo),
      50706,
      'CUPON_MONTO_MINIMO',
    );
    const cupon = await crearCupon({ IDCategoria: idCategoria, Valor: 10 });
    expect(await aplicar(idUsuario, cupon.Codigo)).toMatchObject({ Subtotal: 400, Descuento: 10, Total: 390 });

    const sinLineas = await crearCupon({ IDCategoria: (await crearVariante(admin)).idCategoria });
    await esperarErrorSql(aplicar(idUsuario, sinLineas.Codigo), 50707, 'CUPON_SIN_PRODUCTOS');
  });

  it('un cupón por carrito: aplicar otro lo reemplaza; quitarlo devuelve el total', async () => {
    const { idUsuario } = await clienteConCarrito(100);
    await aplicar(idUsuario, (await crearCupon({ Valor: 10 })).Codigo);
    expect((await aplicar(idUsuario, (await crearCupon({ Valor: 20 })).Codigo)).Descuento).toBe(20);
    const { recordset } = await ejecutarSp<Carrito>(app, 'dbo.SP_Carrito_QuitarCupon', {
      IDUsuario: { type: sql.Int, value: idUsuario },
    });
    expect(recordset[0]).toMatchObject({ Descuento: 0, Total: 100, CodigoCupon: null });
  });

  it('RF-05-AC1: cada rechazo tiene su propio código', async () => {
    const { idUsuario } = await clienteConCarrito(100);
    const caso = async (datos: DatosCupon) => (await crearCupon(datos)).Codigo;

    await esperarErrorSql(aplicar(idUsuario, 'NO-EXISTE-XYZ'), 50701, 'CUPON_INVALIDO');
    const inactivo = await crearCupon();
    await actualizarCupon(inactivo.IDCupon, { Activo: false });
    await esperarErrorSql(aplicar(idUsuario, inactivo.Codigo), 50701, 'CUPON_INVALIDO');
    await esperarErrorSql(
      aplicar(
        idUsuario,
        await caso({ VigenteDesde: new Date(Date.now() + HORA), VigenteHasta: new Date(Date.now() + 2 * HORA) }),
      ),
      50702,
      'CUPON_NO_VIGENTE',
    );
    await esperarErrorSql(
      aplicar(
        idUsuario,
        await caso({ VigenteDesde: new Date(Date.now() - 2 * HORA), VigenteHasta: new Date(Date.now() - HORA) }),
      ),
      50703,
      'CUPON_VENCIDO',
    );
    await esperarErrorSql(aplicar(idUsuario, await caso({ MontoMinimo: 100.01 })), 50706, 'CUPON_MONTO_MINIMO');

    const agotado = await crearCupon({ LimiteTotal: 1 });
    const pedido = await crearPedido(admin);
    await registrarUso(agotado.IDCupon, pedido.idUsuario, pedido.idPedido);
    await esperarErrorSql(aplicar(idUsuario, agotado.Codigo), 50704, 'CUPON_AGOTADO');
  });

  it('límite por cliente: cuenta los usos del cliente que no se liberaron', async () => {
    const pedido = await crearPedido(admin);
    await agregar(pedido.idUsuario, (await crearVariante(admin)).idVariante);
    const cupon = await crearCupon({ LimitePorCliente: 1 });
    await registrarUso(cupon.IDCupon, pedido.idUsuario, pedido.idPedido);
    await esperarErrorSql(aplicar(pedido.idUsuario, cupon.Codigo), 50705, 'CUPON_LIMITE_CLIENTE');
    await liberarUso(pedido.idPedido);
    expect((await aplicar(pedido.idUsuario, cupon.Codigo)).CodigoCupon).toBe(cupon.Codigo);
  });

  it('carrito vacío → 50602; invitado u OPERADOR no aplican cupones', async () => {
    const cupon = await crearCupon();
    await esperarErrorSql(aplicar(await cliente(), cupon.Codigo), 50602, 'CARRITO_VACIO');
    const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' });
    await esperarErrorSql(aplicar(idUsuario, cupon.Codigo), 50003, 'PERMISO_DENEGADO');
  });

  it('FR-404: si el carrito deja de cumplir, el cupón queda con su problema y sin descuento', async () => {
    const { idUsuario, idVariante } = await clienteConCarrito(60, 2);
    const cupon = await crearCupon({ MontoMinimo: 100, Valor: 10 });
    expect((await aplicar(idUsuario, cupon.Codigo)).Descuento).toBe(12);
    await ejecutarSp(app, 'dbo.SP_Carrito_CambiarCantidad', {
      IDUsuario: { type: sql.Int, value: idUsuario },
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
      IDVariante: { type: sql.Int, value: idVariante },
      Cantidad: { type: sql.Int, value: 1 },
    });
    expect(await verCarrito(idUsuario)).toMatchObject({
      CodigoCupon: cupon.Codigo,
      ProblemaCupon: 'CUPON_MONTO_MINIMO',
      Descuento: 0,
      Total: 60,
    });

    await actualizar(admin, 'Cupones', 'IDCupon', cupon.IDCupon, {
      VigenteHasta: new Date(Date.now() - 1000),
      VigenteDesde: new Date(Date.now() - HORA),
    });
    expect((await verCarrito(idUsuario)).ProblemaCupon).toBe('CUPON_VENCIDO');
  });
});

describe('FR-405: consumo del cupón', () => {
  it('RF-05-AC2: con límite total 3 y 8 pedidos simultáneos, solo 3 lo usan', async () => {
    const cupon = await crearCupon({ LimiteTotal: 3 });
    const pedidos = await Promise.all(Array.from({ length: 8 }, () => crearPedido(admin)));
    const resultados = await Promise.allSettled(
      pedidos.map((p) => registrarUso(cupon.IDCupon, p.idUsuario, p.idPedido)),
    );
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const rechazos = resultados.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rechazos.every((r) => String(r.reason?.message).startsWith('CUPON_AGOTADO|'))).toBe(true);
    expect(await usos(cupon.IDCupon)).toBe(3);
  });

  it('el límite por cliente también se respeta con pedidos simultáneos del mismo cliente', async () => {
    const cupon = await crearCupon({ LimitePorCliente: 1 });
    const primero = await crearPedido(admin);
    const otros = await Promise.all(
      Array.from({ length: 3 }, async () => {
        const p = await crearPedido(admin);
        await admin
          .request()
          .input('u', sql.Int, primero.idUsuario)
          .input('p', sql.Int, p.idPedido)
          .query('UPDATE dbo.Pedidos SET IDUsuario = @u WHERE IDPedido = @p');
        return p.idPedido;
      }),
    );
    const resultados = await Promise.allSettled(
      [primero.idPedido, ...otros].map((id) => registrarUso(cupon.IDCupon, primero.idUsuario, id)),
    );
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('liberar devuelve el uso una sola vez', async () => {
    const cupon = await crearCupon({ LimiteTotal: 1 });
    const pedido = await crearPedido(admin);
    await registrarUso(cupon.IDCupon, pedido.idUsuario, pedido.idPedido);
    await liberarUso(pedido.idPedido);
    await liberarUso(pedido.idPedido);
    expect(await usos(cupon.IDCupon)).toBe(0);
  });

  it('un cupón vencido o inactivo no se puede consumir', async () => {
    const cupon = await crearCupon();
    await actualizarCupon(cupon.IDCupon, { Activo: false });
    const pedido = await crearPedido(admin);
    await esperarErrorSql(registrarUso(cupon.IDCupon, pedido.idUsuario, pedido.idPedido), 50701, 'CUPON_INVALIDO');
  });
});
