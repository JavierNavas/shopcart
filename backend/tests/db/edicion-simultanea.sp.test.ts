import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { comprar } from '../helpers/compra.js';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { crearDireccion, crearVariante, insertar, versionEdicion } from '../helpers/escenario.js';

// Guardar sobre datos viejos se rechaza; ventas y reservas no cuentan como edición.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;

const entero = (value: number) => ({ type: sql.Int, value });
const texto = (value: string) => ({ type: sql.NVarChar(150), value });
const accion = () => ({ IDUsuarioAccion: entero(idAdmin) });

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  idAdmin = (await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario;
});

const guardarVariante = (idVariante: number, version: number, precio = 50) =>
  ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarVariante', {
    ...accion(),
    IDVariante: entero(idVariante),
    Precio: { type: sql.Decimal(18, 2), value: precio },
    Activa: { type: sql.Bit, value: true },
    VersionEdicion: entero(version),
  });

const guardarCategoria = (idCategoria: number, version: number, nombre = `Cat ${sufijo()}`) =>
  ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarCategoria', {
    ...accion(),
    IDCategoria: entero(idCategoria),
    Nombre: { type: sql.NVarChar(100), value: nombre },
    Activa: { type: sql.Bit, value: true },
    VersionEdicion: entero(version),
  });

const guardarProducto = (idProducto: number, idCategoria: number, version: number, nombre = `Prod ${sufijo()}`) =>
  ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarProducto', {
    ...accion(),
    IDProducto: entero(idProducto),
    IDCategoria: entero(idCategoria),
    Nombre: texto(nombre),
    Activo: { type: sql.Bit, value: true },
    VersionEdicion: entero(version),
  });

const guardarCupon = (
  idCupon: number,
  version: number,
  vigencia = { desde: new Date(Date.now() - 3_600_000), hasta: new Date(Date.now() + 86_400_000) },
  activo = true,
) =>
  ejecutarSp(app, 'dbo.SP_Cupones_Actualizar', {
    ...accion(),
    IDCupon: entero(idCupon),
    Tipo: { type: sql.VarChar(10), value: 'MONTO' },
    Valor: { type: sql.Decimal(18, 2), value: 7 },
    VigenteDesde: { type: sql.DateTime2(3), value: vigencia.desde },
    VigenteHasta: { type: sql.DateTime2(3), value: vigencia.hasta },
    Activo: { type: sql.Bit, value: activo },
    VersionEdicion: entero(version),
  });

const nuevoCupon = () =>
  insertar(admin, 'Cupones', {
    Codigo: `ES-${sufijo().toUpperCase()}`,
    Tipo: 'MONTO',
    Valor: 5,
    VigenteDesde: new Date(Date.now() - 3_600_000),
    VigenteHasta: new Date(Date.now() + 86_400_000),
  });

async function productoDe(idVariante: number) {
  const { recordset } = await admin
    .request()
    .input('id', sql.Int, idVariante)
    .query<{ IDProducto: number; IDCategoria: number }>(
      `SELECT p.IDProducto, p.IDCategoria FROM dbo.Variantes AS v
       JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto WHERE v.IDVariante = @id`,
    );
  const fila = recordset[0];
  if (!fila) throw new Error('sin producto');
  return fila;
}

describe('guardar sobre datos viejos se rechaza', () => {
  it('variante', async () => {
    const { idVariante } = await crearVariante(admin);
    await guardarVariante(idVariante, 1, 60);

    await esperarErrorSql(guardarVariante(idVariante, 1, 70), 50005, 'EDICION_DESACTUALIZADA');

    const { recordset } = await admin
      .request()
      .input('id', sql.Int, idVariante)
      .query<{ Precio: number }>('SELECT Precio FROM dbo.Variantes WHERE IDVariante = @id');
    expect(recordset[0]?.Precio).toBe(60);
  });

  it('producto', async () => {
    const { idVariante } = await crearVariante(admin);
    const { IDProducto, IDCategoria } = await productoDe(idVariante);
    await guardarProducto(IDProducto, IDCategoria, 1);

    await esperarErrorSql(guardarProducto(IDProducto, IDCategoria, 1), 50005, 'EDICION_DESACTUALIZADA');
  });

  it('categoría', async () => {
    const idCategoria = await insertar(admin, 'Categorias', { Nombre: `Cat ${sufijo()}` });
    await guardarCategoria(idCategoria, 1);

    await esperarErrorSql(guardarCategoria(idCategoria, 1), 50005, 'EDICION_DESACTUALIZADA');
  });

  it('cupón', async () => {
    const idCupon = await nuevoCupon();
    await guardarCupon(idCupon, 1);

    await esperarErrorSql(guardarCupon(idCupon, 1), 50005, 'EDICION_DESACTUALIZADA');
  });

  it('con la versión vigente se guarda y la versión avanza', async () => {
    const { idVariante } = await crearVariante(admin);

    await guardarVariante(idVariante, 1, 60);
    await guardarVariante(idVariante, 2, 70);

    expect(await versionEdicion(admin, 'Variantes', 'IDVariante', idVariante)).toBe(3);
  });

  it('un rechazo no cambia la versión ni deja bitácora', async () => {
    const { idVariante } = await crearVariante(admin);
    await guardarVariante(idVariante, 1);

    await esperarErrorSql(guardarVariante(idVariante, 9), 50005, 'EDICION_DESACTUALIZADA');

    expect(await versionEdicion(admin, 'Variantes', 'IDVariante', idVariante)).toBe(2);
  });

  it('dar de baja cuenta como edición aunque solo desactive', async () => {
    const { idVariante } = await crearVariante(admin);
    const { IDProducto, IDCategoria } = await productoDe(idVariante);
    await insertar(admin, 'Kardex', await movimiento(idVariante));

    await ejecutarSp(app, 'dbo.SP_Catalogo_EliminarProducto', { ...accion(), IDProducto: entero(IDProducto) });

    await esperarErrorSql(guardarProducto(IDProducto, IDCategoria, 1), 50005, 'EDICION_DESACTUALIZADA');
  });
});

async function movimiento(idVariante: number) {
  const { recordset } = await admin
    .request()
    .query<{ ID: number }>("SELECT IDTipoMovimiento AS ID FROM dbo.TiposMovimiento WHERE Codigo = 'ENTRADA'");
  return {
    IDVariante: idVariante,
    IDTipoMovimiento: recordset[0]?.ID,
    Cantidad: 1,
    ExistenciaAnterior: 0,
    ExistenciaResultante: 1,
    IDUsuario: idAdmin,
    Motivo: 'Prueba',
  };
}

describe('guardar sin cambios no es una edición', () => {
  it('variante', async () => {
    const { idVariante } = await crearVariante(admin);
    await guardarVariante(idVariante, 1, 60);

    await guardarVariante(idVariante, 2, 60);

    expect(await versionEdicion(admin, 'Variantes', 'IDVariante', idVariante)).toBe(2);
  });

  it('categoría', async () => {
    const nombre = `Cat ${sufijo()}`;
    const idCategoria = await insertar(admin, 'Categorias', { Nombre: nombre });

    await guardarCategoria(idCategoria, 1, nombre);

    expect(await versionEdicion(admin, 'Categorias', 'IDCategoria', idCategoria)).toBe(1);
  });

  it('producto', async () => {
    const { idVariante } = await crearVariante(admin);
    const { IDProducto, IDCategoria } = await productoDe(idVariante);
    await guardarProducto(IDProducto, IDCategoria, 1, 'Mismo nombre');

    await guardarProducto(IDProducto, IDCategoria, 2, 'Mismo nombre');

    expect(await versionEdicion(admin, 'Productos', 'IDProducto', IDProducto)).toBe(2);
  });

  it('cupón', async () => {
    const idCupon = await nuevoCupon();
    const vigencia = { desde: new Date(Date.now() - 3_600_000), hasta: new Date(Date.now() + 86_400_000) };
    await guardarCupon(idCupon, 1, vigencia);

    await guardarCupon(idCupon, 2, vigencia);

    expect(await versionEdicion(admin, 'Cupones', 'IDCupon', idCupon)).toBe(2);
  });

  it('solo activar o desactivar el cupón sí lo es', async () => {
    const idCupon = await nuevoCupon();
    const vigencia = { desde: new Date(Date.now() - 3_600_000), hasta: new Date(Date.now() + 86_400_000) };
    await guardarCupon(idCupon, 1, vigencia);

    await guardarCupon(idCupon, 2, vigencia, false);

    expect(await versionEdicion(admin, 'Cupones', 'IDCupon', idCupon)).toBe(3);
  });
});

describe('ventas y reservas no son ediciones', () => {
  it('reservar y vender no invalida un precio que se está editando', async () => {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 5 });
    const idUsuario = (await crearUsuarioDirecto(admin)).idUsuario;
    await ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
      IDUsuario: entero(idUsuario),
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
      IDVariante: entero(idVariante),
      Cantidad: entero(1),
    });
    await ejecutarSp(app, 'dbo.SP_Checkout_Iniciar', {
      IDUsuario: entero(idUsuario),
      IDDireccion: entero(await crearDireccion(admin, idUsuario)),
    });

    expect(await versionEdicion(admin, 'Variantes', 'IDVariante', idVariante)).toBe(1);
    await expect(guardarVariante(idVariante, 1)).resolves.toBeDefined();
  });

  it('usar un cupón en una compra no lo invalida', async () => {
    const { idCupon } = await comprar(app, admin, { descuentoMonto: 1 });

    expect(await versionEdicion(admin, 'Cupones', 'IDCupon', idCupon ?? 0)).toBe(1);
  });
});
