import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql, type ParametroSp } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { comprar } from '../helpers/compra.js';
import { insertar } from '../helpers/escenario.js';

// RF-09: consulta de la bitácora para el administrador, con filtro por módulo y paginada.
// Cada prueba usa una entidad propia (Prueba-xxxx) para no ver los registros de las demás.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;
let operador: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  idAdmin = (await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario;
  operador = (await crearUsuarioDirecto(admin, { rol: 'OPERADOR' })).idUsuario;
});

const entero = (value: number | null) => ({ type: sql.Int, value });
const texto = (n: number, value: string | null) => ({ type: sql.VarChar(n), value });

interface FilaBitacora {
  IDBitacora: number;
  Modulo: string;
  Entidad: string;
  IDEntidad: number;
  Accion: string;
  ValorAnterior: string | null;
  ValorNuevo: string | null;
  IDUsuario: number | null;
  NombreUsuario: string | null;
  RolUsuario: string | null;
  Fecha: Date;
  TotalFilas: number;
}

function listar(filtros: Record<string, ParametroSp> = {}, quien = idAdmin) {
  return ejecutarSp<FilaBitacora>(app, 'dbo.SP_Bitacora_Listar', {
    IDUsuarioAccion: entero(quien),
    Pagina: entero(1),
    TamanoPagina: entero(20),
    ...filtros,
    // BIGINT llega como texto desde mssql.
  }).then((r) => r.recordset.map((f) => ({ ...f, IDBitacora: Number(f.IDBitacora), IDEntidad: Number(f.IDEntidad) })));
}

const registro = (entidad: string, valores: Record<string, unknown>) =>
  insertar(admin, 'Bitacora', { Modulo: 'Catalogo', Entidad: entidad, IDEntidad: 1, Accion: 'MODIFICAR', ...valores });

describe('FR-801..804: consulta con filtros', () => {
  it('filtra por módulo y entidad, del más reciente al más antiguo, con quién lo hizo', async () => {
    const entidad = `Prueba-${sufijo()}`;
    const primero = await registro(entidad, {
      ValorAnterior: '{"Precio":100}',
      ValorNuevo: '{"Precio":90}',
      IDUsuario: idAdmin,
    });
    const segundo = await registro(entidad, { Accion: 'DESACTIVAR', IDUsuario: idAdmin });
    await registro(entidad, { Modulo: 'Cupones', Accion: 'CREAR' });

    const filas = await listar({ Modulo: texto(20, 'Catalogo'), Entidad: texto(50, entidad) });
    expect(filas.map((f) => f.IDBitacora)).toEqual([segundo, primero]);
    expect(filas[1]).toMatchObject({
      Modulo: 'Catalogo',
      Entidad: entidad,
      Accion: 'MODIFICAR',
      ValorAnterior: '{"Precio":100}',
      ValorNuevo: '{"Precio":90}',
      IDUsuario: idAdmin,
      RolUsuario: 'ADMIN',
      TotalFilas: 2,
    });
    expect(filas[1]?.NombreUsuario).toEqual(expect.any(String));

    const todas = await listar({ Entidad: texto(50, entidad) });
    expect(todas).toHaveLength(3);
    const cupones = await listar({ Entidad: texto(50, entidad), Accion: texto(20, 'CREAR') });
    expect(cupones.map((f) => [f.Modulo, f.IDUsuario])).toEqual([['Cupones', null]]);
  });

  it('las acciones reales quedan registradas: el pedido creado y su cambio de estado', async () => {
    const compra = await comprar(app, admin);
    await ejecutarSp(app, 'dbo.SP_Pedidos_CambiarEstado', {
      IDUsuarioAccion: entero(operador),
      IDPedido: entero(compra.idPedido),
      Estado: texto(20, 'EnPreparacion'),
      Comentario: { type: sql.NVarChar(250), value: 'Empacando' },
    });

    const filas = await listar({
      Modulo: texto(20, 'Pedidos'),
      Entidad: texto(50, 'Pedido'),
      IDEntidad: { type: sql.BigInt, value: compra.idPedido },
    });
    expect(filas.map((f) => [f.Accion, f.IDUsuario])).toEqual([
      ['CAMBIAR_ESTADO', operador],
      ['CREAR', compra.idUsuario],
    ]);
    expect(JSON.parse(filas[0]?.ValorAnterior ?? '{}')).toEqual({ Estado: 'Pagado' });
    expect(JSON.parse(filas[0]?.ValorNuevo ?? '{}')).toEqual({ Estado: 'EnPreparacion', Comentario: 'Empacando' });

    const delOperador = await listar({ IDUsuario: entero(operador), Modulo: texto(20, 'Pedidos') });
    expect(delOperador.some((f) => f.IDEntidad === compra.idPedido)).toBe(true);
  });

  it('filtra por fechas (desde incluida, hasta excluida) y pagina', async () => {
    const entidad = `Prueba-${sufijo()}`;
    const ids: number[] = [];
    for (const dia of [1, 2, 3, 4, 5])
      ids.push(await registro(entidad, { Fecha: new Date(Date.UTC(2020, 0, dia, 12)) }));

    const rango = await listar({
      Entidad: texto(50, entidad),
      Desde: { type: sql.DateTimeOffset, value: new Date(Date.UTC(2020, 0, 2, 12)) },
      Hasta: { type: sql.DateTimeOffset, value: new Date(Date.UTC(2020, 0, 4, 12)) },
    });
    expect(rango.map((f) => f.IDBitacora)).toEqual([ids[2], ids[1]]);

    const pagina2 = await listar({ Entidad: texto(50, entidad), Pagina: entero(2), TamanoPagina: entero(2) });
    expect(pagina2.map((f) => [f.IDBitacora, f.TotalFilas])).toEqual([
      [ids[2], 5],
      [ids[1], 5],
    ]);
  });
});

describe('FR-801, FR-805: acceso y validación', () => {
  it('solo el administrador consulta; filtros fuera del catálogo se rechazan', async () => {
    await esperarErrorSql(listar({}, operador), 50003, 'PERMISO_DENEGADO');
    await esperarErrorSql(listar({ Modulo: texto(20, 'Otro') }), 50001, 'VALIDACION');
    await esperarErrorSql(listar({ Accion: texto(20, 'BORRAR') }), 50001, 'VALIDACION');
    await esperarErrorSql(listar({ TamanoPagina: entero(101) }), 50001, 'VALIDACION');
    await esperarErrorSql(
      listar({
        Desde: { type: sql.DateTimeOffset, value: new Date(Date.UTC(2020, 0, 5)) },
        Hasta: { type: sql.DateTimeOffset, value: new Date(Date.UTC(2020, 0, 1)) },
      }),
      50001,
      'VALIDACION',
    );
  });

  it('la aplicación no lee la tabla directo ni escribe registros', async () => {
    await esperarErrorSql(app.request().query('SELECT TOP 1 * FROM dbo.Bitacora'), 229);
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Bitacora_Registrar', {
        Modulo: texto(20, 'Catalogo'),
        Entidad: texto(50, 'Falso'),
        IDEntidad: { type: sql.BigInt, value: 1 },
        Accion: texto(20, 'CREAR'),
      }),
      229,
    );
  });
});
