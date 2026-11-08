import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { comprar, type Compra } from '../helpers/compra.js';
import { actualizar, crearVariante } from '../helpers/escenario.js';

// RF-08: reportes solo con pedidos completados (Pagado en adelante), sin cancelados y descontando devoluciones.
// Cada prueba mueve sus pedidos a una semana propia del pasado lejano, así otras pruebas no alteran los totales.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;
let operador: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  idAdmin = (await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario;
  operador = (await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario;
});

const DIA = 86_400_000;
const entero = (value: number | null) => ({ type: sql.Int, value });
const fecha = (d: Date) => ({ type: sql.Date, value: d });

/** Un lunes al azar entre 1800 y 1998 (medianoche UTC); el driver manda las fechas como datetime, que empieza en 1753. */
function lunesAlAzar(): Date {
  const base = Date.UTC(1800, 0, 6); // 6 de enero de 1800: lunes
  return new Date(base + 7 * DIA * Math.floor(Math.random() * 10_380));
}
const mas = (d: Date, dias: number, horasUtc = 0) => new Date(d.getTime() + dias * DIA + horasUtc * 3_600_000);

const mover = (c: Compra, cuando: Date) => actualizar(admin, 'Pedidos', 'IDPedido', c.idPedido, { CreadoEn: cuando });

const cambiar = (idPedido: number, estado: string) =>
  ejecutarSp(app, 'dbo.SP_Pedidos_CambiarEstado', {
    IDUsuarioAccion: entero(operador),
    IDPedido: entero(idPedido),
    Estado: { type: sql.VarChar(20), value: estado },
    Comentario: { type: sql.NVarChar(250), value: null },
  });

async function devolverUna(c: Compra) {
  for (const e of ['EnPreparacion', 'Despachado', 'Entregado']) await cambiar(c.idPedido, e);
  await ejecutarSp(app, 'dbo.SP_Pedidos_RegistrarDevolucion', {
    IDUsuarioAccion: entero(operador),
    IDPedido: entero(c.idPedido),
    Motivo: { type: sql.NVarChar(250), value: 'Prueba de reportes' },
    Lineas: {
      type: sql.NVarChar(sql.MAX),
      value: JSON.stringify([{ IDPedidoDetalle: c.lineas[0]?.idPedidoDetalle, Cantidad: 1 }]),
    },
  });
}

const periodo = (desde: Date, hasta: Date) => ({ Desde: fecha(desde), Hasta: fecha(hasta) });

async function reporte<T>(
  sp: string,
  params: Record<string, { type: sql.ISqlType | (() => sql.ISqlType); value: unknown }>,
  quien = idAdmin,
) {
  return (await ejecutarSp<T>(app, sp, { IDUsuarioAccion: entero(quien), ...params })).recordset;
}

interface FilaVentas {
  Periodo: Date;
  Pedidos: number;
  VentasBrutas: number;
  Devoluciones: number;
  VentasNetas: number;
  TicketPromedio: number;
}

/**
 * Semana de prueba (L = lunes):
 *   A: 2 × Q100 + Q35 envío = Q235, L 12:00 UTC
 *   B: 1 × Q50 + Q35 = Q85, L+1 03:00 UTC → en Guatemala todavía es L (21:00)
 *   C: cancelado, L 13:00 UTC → no cuenta
 *   D: 1 × Q100 + Q35 = Q135, L+2, entregado y devuelta su unidad (−Q100) → neto Q35
 */
async function semanaDePrueba() {
  const lunes = lunesAlAzar();
  const [a, b, c, d] = await Promise.all([
    comprar(app, admin, { lineas: [{ precio: 100, cantidad: 2 }] }),
    comprar(app, admin, { lineas: [{ precio: 50, cantidad: 1 }] }),
    comprar(app, admin, { lineas: [{ precio: 70, cantidad: 1 }] }),
    comprar(app, admin, { lineas: [{ precio: 100, cantidad: 1 }] }),
  ]);
  if (!a || !b || !c || !d) throw new Error('compras incompletas');
  await cambiar(c.idPedido, 'Cancelado');
  await devolverUna(d);
  await Promise.all([
    mover(a, mas(lunes, 0, 12)),
    mover(b, mas(lunes, 1, 3)),
    mover(c, mas(lunes, 0, 13)),
    mover(d, mas(lunes, 2, 12)),
  ]);
  return { lunes, a, b, c, d };
}

describe('FR-701: ventas por día, semana y mes', () => {
  it('agrupa en hora de Guatemala, excluye cancelados, descuenta devoluciones y rellena días sin ventas', async () => {
    const { lunes } = await semanaDePrueba();

    const dias = await reporte<FilaVentas>('dbo.SP_Reportes_Ventas', {
      Agrupacion: { type: sql.VarChar(10), value: 'DIA' },
      ...periodo(lunes, mas(lunes, 3)),
    });
    expect(dias.map((d) => [d.Pedidos, d.VentasBrutas, d.Devoluciones, d.VentasNetas, d.TicketPromedio])).toEqual([
      [2, 320, 0, 320, 160],
      [0, 0, 0, 0, 0],
      [1, 135, 100, 35, 35],
      [0, 0, 0, 0, 0],
    ]);
    expect(dias[0]?.Periodo.toISOString().slice(0, 10)).toBe(lunes.toISOString().slice(0, 10));

    const semanas = await reporte<FilaVentas>('dbo.SP_Reportes_Ventas', {
      Agrupacion: { type: sql.VarChar(10), value: 'SEMANA' },
      ...periodo(lunes, mas(lunes, 6)),
    });
    expect(semanas).toEqual([
      expect.objectContaining({
        Pedidos: 3,
        VentasBrutas: 455,
        Devoluciones: 100,
        VentasNetas: 355,
        TicketPromedio: 118.33,
      }),
    ]);

    const meses = await reporte<FilaVentas>('dbo.SP_Reportes_Ventas', {
      Agrupacion: { type: sql.VarChar(10), value: 'MES' },
      ...periodo(lunes, mas(lunes, 6)),
    });
    expect(meses.reduce((s, m) => s + m.Pedidos, 0)).toBe(3);
    expect(meses[0]?.Periodo.getUTCDate()).toBe(1);
  });

  it('el resumen del periodo trae los indicadores del dashboard', async () => {
    const { lunes } = await semanaDePrueba();
    const [resumen] = await reporte<Record<string, number>>('dbo.SP_Reportes_Resumen', periodo(lunes, mas(lunes, 2)));
    expect(resumen).toMatchObject({
      Pedidos: 3,
      VentasBrutas: 455,
      Devoluciones: 100,
      VentasNetas: 355,
      TicketPromedio: 118.33,
      UnidadesVendidas: 3,
      PedidosCancelados: 1,
    });
  });
});

describe('FR-703..704: categorías y productos más vendidos', () => {
  it('ventas netas por categoría (sin envío) y top de productos por unidades netas', async () => {
    const { lunes, a, b } = await semanaDePrueba();
    const categorias = await reporte<{
      IDCategoria: number;
      Unidades: number;
      Ventas: number;
      Pedidos: number;
      Porcentaje: number;
    }>('dbo.SP_Reportes_VentasPorCategoria', periodo(lunes, mas(lunes, 6)));
    const idCategoria = async (c: Compra) =>
      (
        await admin
          .request()
          .input('id', c.lineas[0]?.idPedidoDetalle)
          .query<{ ID: number }>('SELECT IDCategoria AS ID FROM dbo.PedidoDetalle WHERE IDPedidoDetalle = @id')
      ).recordset[0]?.ID;
    // La categoría de D no aparece: su única unidad se devolvió.
    expect(categorias.map((x) => [x.IDCategoria, x.Pedidos, x.Unidades, x.Ventas, x.Porcentaje])).toEqual([
      [await idCategoria(a), 1, 2, 200, 80],
      [await idCategoria(b), 1, 1, 50, 20],
    ]);

    const top = await reporte<{ IDProducto: number; Unidades: number; Ventas: number }>(
      'dbo.SP_Reportes_TopProductos',
      {
        ...periodo(lunes, mas(lunes, 6)),
        Limite: entero(10),
      },
    );
    expect(top.map((t) => [t.Unidades, t.Ventas])).toEqual([
      [2, 200],
      [1, 50],
    ]);
    const conDevolucion = await reporte<{ IDProducto: number }>('dbo.SP_Reportes_TopProductos', {
      ...periodo(mas(lunes, 2), mas(lunes, 2)),
      Limite: entero(10),
    });
    expect(conDevolucion).toEqual([]);
  });
});

describe('FR-705: carritos abandonados', () => {
  it('lista carritos con productos y sin actividad (clientes e invitados), con su subtotal', async () => {
    const lunes = lunesAlAzar();
    const { idVariante } = await crearVariante(admin, { Precio: 25 });
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const agregar = (idUsuario: number | null) =>
      ejecutarSp<{ TokenInvitado: string | null }>(app, 'dbo.SP_Carrito_AgregarItem', {
        IDUsuario: entero(idUsuario),
        TokenInvitado: { type: sql.UniqueIdentifier, value: null },
        IDVariante: entero(idVariante),
        Cantidad: entero(3),
      });
    await agregar(idUsuario);
    const token = (await agregar(null)).recordset[0]?.TokenInvitado;
    await admin
      .request()
      .input('id', idUsuario)
      .input('cuando', mas(lunes, 0, 12))
      .query("UPDATE dbo.Carritos SET UltimaActividadEn = @cuando WHERE IDUsuario = @id AND Estado = 'Activo'");
    await admin
      .request()
      .input('token', token)
      .input('cuando', mas(lunes, 0, 15))
      .query('UPDATE dbo.Carritos SET UltimaActividadEn = @cuando WHERE TokenInvitado = @token');

    const lista = await reporte<{
      IDCliente: number | null;
      CantidadArticulos: number;
      Subtotal: number;
      TotalFilas: number;
    }>('dbo.SP_Reportes_CarritosAbandonados', {
      Horas: entero(null),
      ...periodo(lunes, lunes),
      Pagina: entero(1),
      TamanoPagina: entero(20),
    });
    expect(lista).toEqual([
      expect.objectContaining({ IDCliente: null, CantidadArticulos: 3, Subtotal: 75, TotalFilas: 2 }),
      expect.objectContaining({ IDCliente: idUsuario, CantidadArticulos: 3, Subtotal: 75 }),
    ]);
  });

  it('las horas sin actividad son configurables', async () => {
    const { idVariante } = await crearVariante(admin);
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
      IDUsuario: entero(idUsuario),
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
      IDVariante: entero(idVariante),
      Cantidad: entero(1),
    });
    await admin
      .request()
      .input('id', idUsuario)
      .input('cuando', new Date(Date.now() - 3 * 3_600_000))
      .query("UPDATE dbo.Carritos SET UltimaActividadEn = @cuando WHERE IDUsuario = @id AND Estado = 'Activo'");
    const hoy = new Date(Date.now() - 6 * 3_600_000);
    const hoyLocal = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()));
    // Todas las páginas: la base de pruebas acumula carritos de otras corridas.
    const buscar = async (horas: number) => {
      for (let pagina = 1; ; pagina += 1) {
        const filas = await reporte<{ IDCliente: number | null }>('dbo.SP_Reportes_CarritosAbandonados', {
          Horas: entero(horas),
          ...periodo(mas(hoyLocal, -1), hoyLocal),
          Pagina: entero(pagina),
          TamanoPagina: entero(100),
        });
        if (filas.some((c) => c.IDCliente === idUsuario)) return true;
        if (filas.length < 100) return false;
      }
    };

    expect(await buscar(2)).toBe(true);
    expect(await buscar(24)).toBe(false);
  });
});

describe('acceso y validación', () => {
  it('solo un administrador ve los reportes; el periodo debe ser válido', async () => {
    const hoy = new Date();
    await esperarErrorSql(reporte('dbo.SP_Reportes_Resumen', periodo(hoy, hoy), operador), 50003, 'PERMISO_DENEGADO');
    await esperarErrorSql(reporte('dbo.SP_Reportes_Resumen', periodo(hoy, mas(hoy, -1))), 50001, 'VALIDACION');
    await esperarErrorSql(
      reporte('dbo.SP_Reportes_Ventas', { Agrupacion: { type: sql.VarChar(10), value: 'HORA' }, ...periodo(hoy, hoy) }),
      50001,
      'VALIDACION',
    );
    const sinPeriodo = { Desde: { type: sql.Date, value: null }, Hasta: { type: sql.Date, value: null } };
    const [porDefecto] = await reporte<{ Desde: Date; Hasta: Date }>('dbo.SP_Reportes_Resumen', sinPeriodo);
    expect(porDefecto && (porDefecto.Hasta.getTime() - porDefecto.Desde.getTime()) / DIA).toBe(29);
  });
});
