import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { actualizar, crearVariante, type Valores } from '../helpers/escenario.js';

// RF-04: carrito de cliente e invitado, totales en la BD y fusión al iniciar sesión.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
});

interface Linea {
  IDVariante: number;
  SKU: string;
  NombreProducto: string;
  PrecioUnitario: number;
  Cantidad: number;
  ExistenciaDisponible: number;
  TotalLinea: number;
  Problema: string | null;
}
interface Carrito {
  TokenInvitado: string | null;
  CantidadArticulos: number;
  Subtotal: number;
  Descuento: number;
  Total: number;
  Lineas: string;
}

interface Duenio {
  idUsuario?: number | null;
  token?: string | null;
}

const dueno = ({ idUsuario = null, token = null }: Duenio) => ({
  IDUsuario: { type: sql.Int, value: idUsuario },
  TokenInvitado: { type: sql.UniqueIdentifier, value: token },
});

async function llamar(
  sp: string,
  quien: Duenio,
  extra: Record<string, { type: sql.ISqlType | (() => sql.ISqlType); value: unknown }> = {},
) {
  const { recordset } = await ejecutarSp<Carrito>(app, sp, { ...dueno(quien), ...extra });
  const fila = recordset[0];
  if (!fila) throw new Error(`${sp} no devolvió el carrito`);
  return { ...fila, lineas: JSON.parse(fila.Lineas ?? '[]') as Linea[] };
}

const obtener = (quien: Duenio) => llamar('dbo.SP_Carrito_Obtener', quien);
const agregar = (quien: Duenio, idVariante: number, cantidad: number) =>
  llamar('dbo.SP_Carrito_AgregarItem', quien, {
    IDVariante: { type: sql.Int, value: idVariante },
    Cantidad: { type: sql.Int, value: cantidad },
  });
const cambiar = (quien: Duenio, idVariante: number, cantidad: number) =>
  llamar('dbo.SP_Carrito_CambiarCantidad', quien, {
    IDVariante: { type: sql.Int, value: idVariante },
    Cantidad: { type: sql.Int, value: cantidad },
  });
const quitar = (quien: Duenio, idVariante: number) =>
  llamar('dbo.SP_Carrito_QuitarItem', quien, { IDVariante: { type: sql.Int, value: idVariante } });
const vaciar = (quien: Duenio) => llamar('dbo.SP_Carrito_Vaciar', quien);
const fusionar = (idUsuario: number, token: string) => llamar('dbo.SP_Carrito_Fusionar', { idUsuario, token });

const cliente = async () => ({ idUsuario: (await crearUsuarioDirecto(admin)).idUsuario });

describe('FR-303: agregar, cambiar, quitar y vaciar', () => {
  it('agregar suma a la línea existente y calcula los totales', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin, { Precio: 149.9, ExistenciaFisica: 10 });
    await agregar(yo, idVariante, 2);
    const carrito = await agregar(yo, idVariante, 1);
    expect(carrito).toMatchObject({
      TokenInvitado: null,
      CantidadArticulos: 3,
      Subtotal: 449.7,
      Descuento: 0,
      Total: 449.7,
    });
    expect(carrito.lineas).toEqual([
      expect.objectContaining({
        IDVariante: idVariante,
        Cantidad: 3,
        PrecioUnitario: 149.9,
        TotalLinea: 449.7,
        Problema: null,
      }),
    ]);
  });

  it('cambiar fija la cantidad; quitar y vaciar dejan el carrito vacío', async () => {
    const yo = await cliente();
    const a = await crearVariante(admin);
    const b = await crearVariante(admin);
    await agregar(yo, a.idVariante, 1);
    await agregar(yo, b.idVariante, 1);
    expect((await cambiar(yo, a.idVariante, 5)).lineas.find((l) => l.IDVariante === a.idVariante)?.Cantidad).toBe(5);
    expect((await quitar(yo, a.idVariante)).lineas.map((l) => l.IDVariante)).toEqual([b.idVariante]);
    expect(await vaciar(yo)).toMatchObject({ CantidadArticulos: 0, Subtotal: 0, Total: 0, lineas: [] });
  });

  it('cambiar o quitar una variante que no está en el carrito → 50004', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin);
    await esperarErrorSql(cambiar(yo, idVariante, 1), 50004, 'NO_ENCONTRADO');
    await esperarErrorSql(quitar(yo, idVariante), 50004, 'NO_ENCONTRADO');
  });

  it.each([0, -1, 1001])('cantidad %i → 50001', async (cantidad) => {
    const { idVariante } = await crearVariante(admin);
    await esperarErrorSql(agregar(await cliente(), idVariante, cantidad), 50001, 'VALIDACION');
  });

  it('un cliente sin carrito ve uno vacío y no se crea nada', async () => {
    const yo = await cliente();
    expect(await obtener(yo)).toMatchObject({ CantidadArticulos: 0, Total: 0, lineas: [] });
    const { recordset } = await admin
      .request()
      .input('id', sql.Int, yo.idUsuario)
      .query('SELECT 1 FROM dbo.Carritos WHERE IDUsuario = @id');
    expect(recordset).toHaveLength(0);
  });
});

describe('FR-304 / FR-305: existencia y variantes no vendibles', () => {
  it('RF-04-AC1: no se agrega más que lo disponible (física − reservada)', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 5, ExistenciaReservada: 2 });
    await agregar(yo, idVariante, 2);
    await esperarErrorSql(agregar(yo, idVariante, 2), 50601, 'EXISTENCIA_INSUFICIENTE');
    await esperarErrorSql(cambiar(yo, idVariante, 4), 50601, 'EXISTENCIA_INSUFICIENTE');
    expect((await cambiar(yo, idVariante, 3)).lineas[0]?.Cantidad).toBe(3);
  });

  it.each([
    ['variante inactiva', { variante: { Activa: false } }],
    ['producto inactivo', { producto: { Activo: false } }],
    ['categoría inactiva', { categoria: { Activa: false } }],
  ])('%s → 50004', async (_caso, cambios: { variante?: Valores; producto?: Valores; categoria?: Valores }) => {
    const v = await crearVariante(admin);
    if (cambios.variante) await actualizar(admin, 'Variantes', 'IDVariante', v.idVariante, cambios.variante);
    if (cambios.producto) await actualizar(admin, 'Productos', 'IDProducto', v.idProducto, cambios.producto);
    if (cambios.categoria) await actualizar(admin, 'Categorias', 'IDCategoria', v.idCategoria, cambios.categoria);
    await esperarErrorSql(agregar(await cliente(), v.idVariante, 1), 50004, 'NO_ENCONTRADO');
  });

  it('una línea que dejó de venderse o se quedó sin existencia se marca con su problema', async () => {
    const yo = await cliente();
    const a = await crearVariante(admin);
    const b = await crearVariante(admin, { ExistenciaFisica: 3 });
    await agregar(yo, a.idVariante, 1);
    await agregar(yo, b.idVariante, 3);
    await actualizar(admin, 'Variantes', 'IDVariante', a.idVariante, { Activa: false });
    await actualizar(admin, 'Variantes', 'IDVariante', b.idVariante, { ExistenciaReservada: 2 });
    const { lineas } = await obtener(yo);
    expect(lineas.find((l) => l.IDVariante === a.idVariante)?.Problema).toBe('NO_DISPONIBLE');
    expect(lineas.find((l) => l.IDVariante === b.idVariante)).toMatchObject({
      Problema: 'EXISTENCIA_INSUFICIENTE',
      ExistenciaDisponible: 1,
    });
  });
});

describe('RF-04-AC2: totales sin errores de redondeo', () => {
  it('0.10 × 3 + 0.20 = 0.50 y 33.33 × 3 = 99.99 exactos', async () => {
    const yo = await cliente();
    const a = await crearVariante(admin, { Precio: 0.1 });
    const b = await crearVariante(admin, { Precio: 0.2 });
    const c = await crearVariante(admin, { Precio: 33.33 });
    await agregar(yo, a.idVariante, 3);
    expect((await agregar(yo, b.idVariante, 1)).Subtotal).toBe(0.5);
    const carrito = await agregar(yo, c.idVariante, 3);
    expect(carrito.Subtotal).toBe(100.49);
    expect(carrito.lineas.find((l) => l.IDVariante === c.idVariante)?.TotalLinea).toBe(99.99);
  });

  it('el precio es el actual de la variante', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin, { Precio: 50 });
    await agregar(yo, idVariante, 2);
    await actualizar(admin, 'Variantes', 'IDVariante', idVariante, { Precio: 45.5 });
    expect((await obtener(yo)).Total).toBe(91);
  });
});

describe('FR-301 / FR-302 / FR-310: dueño del carrito', () => {
  it('un invitado recibe un token nuevo y con él vuelve a su carrito', async () => {
    const { idVariante } = await crearVariante(admin);
    const nuevo = await agregar({}, idVariante, 1);
    expect(nuevo.TokenInvitado).toMatch(/^[0-9A-F-]{36}$/i);
    expect((await obtener({ token: nuevo.TokenInvitado })).CantidadArticulos).toBe(1);
  });

  it('un token desconocido ve un carrito vacío; al agregar se crea uno con otro token', async () => {
    const inventado = crypto.randomUUID();
    expect(await obtener({ token: inventado })).toMatchObject({ CantidadArticulos: 0, TokenInvitado: null });
    const { idVariante } = await crearVariante(admin);
    const creado = await agregar({ token: inventado }, idVariante, 1);
    expect(creado.TokenInvitado?.toLowerCase()).not.toBe(inventado);
  });

  it('OPERADOR y ADMIN no tienen carrito (50003); un usuario inexistente o inactivo tampoco', async () => {
    const { idVariante } = await crearVariante(admin);
    for (const rol of ['OPERADOR', 'ADMIN'] as const) {
      const { idUsuario } = await crearUsuarioDirecto(admin, { rol });
      await esperarErrorSql(agregar({ idUsuario }, idVariante, 1), 50003, 'PERMISO_DENEGADO');
    }
    const inactivo = await cliente();
    await actualizar(admin, 'Usuarios', 'IDUsuario', inactivo.idUsuario, { Activo: false });
    await esperarErrorSql(agregar(inactivo, idVariante, 1), 50003, 'PERMISO_DENEGADO');
  });

  it('el carrito de un cliente no se mezcla con el de otro', async () => {
    const [ana, beto] = [await cliente(), await cliente()];
    const { idVariante } = await crearVariante(admin);
    await agregar(ana, idVariante, 2);
    expect((await obtener(beto)).CantidadArticulos).toBe(0);
  });

  it('FR-311: cada cambio actualiza la última actividad', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin);
    await agregar(yo, idVariante, 1);
    await admin
      .request()
      .input('id', sql.Int, yo.idUsuario)
      .query("UPDATE dbo.Carritos SET UltimaActividadEn = '2020-01-01' WHERE IDUsuario = @id");
    await cambiar(yo, idVariante, 2);
    const { recordset } = await admin
      .request()
      .input('id', sql.Int, yo.idUsuario)
      .query<{ UltimaActividadEn: Date }>(
        "SELECT UltimaActividadEn FROM dbo.Carritos WHERE IDUsuario = @id AND Estado = 'Activo'",
      );
    expect(recordset[0]?.UltimaActividadEn.getFullYear()).toBeGreaterThan(2020);
  });
});

describe('FR-309: fusión al iniciar sesión', () => {
  it('suma cantidades topadas al disponible, agrega líneas nuevas y marca el carrito de invitado', async () => {
    const yo = await cliente();
    const comun = await crearVariante(admin, { ExistenciaFisica: 4 });
    const soloInvitado = await crearVariante(admin);
    await agregar(yo, comun.idVariante, 3);
    const { TokenInvitado: token } = await agregar({}, comun.idVariante, 3);
    await agregar({ token }, soloInvitado.idVariante, 2);

    const carrito = await fusionar(yo.idUsuario, token as string);
    expect(carrito.TokenInvitado).toBeNull();
    expect(carrito.lineas.find((l) => l.IDVariante === comun.idVariante)?.Cantidad).toBe(4);
    expect(carrito.lineas.find((l) => l.IDVariante === soloInvitado.idVariante)?.Cantidad).toBe(2);

    // El carrito de invitado ya no se usa y repetir la fusión no duplica.
    expect((await obtener({ token })).CantidadArticulos).toBe(0);
    expect((await fusionar(yo.idUsuario, token as string)).CantidadArticulos).toBe(6);
  });

  it('un cliente sin carrito adopta el de invitado; las líneas no vendibles se descartan', async () => {
    const yo = await cliente();
    const buena = await crearVariante(admin);
    const mala = await crearVariante(admin);
    const { TokenInvitado: token } = await agregar({}, buena.idVariante, 1);
    await agregar({ token }, mala.idVariante, 1);
    await actualizar(admin, 'Variantes', 'IDVariante', mala.idVariante, { Activa: false });
    expect((await fusionar(yo.idUsuario, token as string)).lineas.map((l) => l.IDVariante)).toEqual([buena.idVariante]);
  });
});

describe('FR-312: concurrencia', () => {
  it('agregados simultáneos del mismo cliente: un carrito y nunca más que lo disponible', async () => {
    const yo = await cliente();
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 5 });
    const resultados = await Promise.allSettled(Array.from({ length: 8 }, () => agregar(yo, idVariante, 1)));
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    const { recordset } = await admin
      .request()
      .input('id', sql.Int, yo.idUsuario)
      .query<{ Carritos: number; Cantidad: number }>(
        `SELECT COUNT(DISTINCT c.IDCarrito) AS Carritos, SUM(d.Cantidad) AS Cantidad
         FROM dbo.Carritos c JOIN dbo.CarritoDetalle d ON d.IDCarrito = c.IDCarrito WHERE c.IDUsuario = @id`,
      );
    expect(recordset[0]).toEqual({ Carritos: 1, Cantidad: 5 });
  });
});
