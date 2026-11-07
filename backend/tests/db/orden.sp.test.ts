import { beforeAll, describe, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';

// `x NOT IN (...)` no se cumple cuando x es NULL: sin ISNULL, un orden nulo pasaría la validación
// y los CASE del ORDER BY quedarían sin efecto.

const LISTADOS = [
  'SP_Bitacora_Listar',
  'SP_Inventario_ListarExistencias',
  'SP_Cupones_Listar',
  'SP_Pedidos_Listar',
  'SP_Reportes_CarritosAbandonados',
  'SP_Usuarios_Listar',
  'SP_Catalogo_BuscarProductos',
];

let app: sql.ConnectionPool;
let idAdmin: number;

beforeAll(async () => {
  const [conexion, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  app = conexion;
  idAdmin = (await crearUsuarioDirecto(admin, { rol: 'ADMIN' })).idUsuario;
});

describe.each(LISTADOS)('%s', (sp) => {
  it.each(['OrdenarPor', 'Direccion'])('rechaza @%s nulo', async (parametro) => {
    await esperarErrorSql(
      ejecutarSp(app, sp, {
        ...(sp !== 'SP_Catalogo_BuscarProductos' && {
          IDUsuarioAccion: { type: sql.Int, value: idAdmin },
        }),
        [parametro]: { type: sql.VarChar(20), value: null },
      }),
      50001,
      'VALIDACION',
    );
  });
});
