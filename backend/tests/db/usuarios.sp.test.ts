import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import {
  correoUnico,
  crearUsuarioDirecto,
  hashFalso,
  hashToken,
  randomUUID,
  sufijo,
  type CodigoRol,
} from '../helpers/datos.js';

// SP de administración de usuarios (contracts/sp-auth-usuarios.md), con la identidad de la aplicación.

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
});

beforeEach(async () => {
  ({ idUsuario: idAdmin } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' }));
});

interface FilaUsuario {
  IDUsuario: number;
  Correo: string;
  CodigoRol: CodigoRol;
  Activo: boolean;
  TotalFilas?: number;
}

function crearInterno(idAccion: number, correo = correoUnico('interno'), rol = 'OPERADOR') {
  return ejecutarSp<FilaUsuario>(app, 'dbo.SP_Usuarios_CrearUsuarioInterno', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Correo: { type: sql.NVarChar(254), value: correo },
    HashContrasena: { type: sql.VarChar(255), value: hashFalso() },
    Nombres: { type: sql.NVarChar(100), value: 'Olga' },
    Apellidos: { type: sql.NVarChar(100), value: 'Ramírez' },
    CodigoRol: { type: sql.VarChar(20), value: rol },
  });
}

function cambiarEstado(idAccion: number, idUsuario: number, activo: boolean) {
  return ejecutarSp<FilaUsuario>(app, 'dbo.SP_Usuarios_CambiarEstado', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    IDUsuario: { type: sql.Int, value: idUsuario },
    Activo: { type: sql.Bit, value: activo },
  });
}

function cambiarRol(idAccion: number, idUsuario: number, rol: string) {
  return ejecutarSp<FilaUsuario>(app, 'dbo.SP_Usuarios_CambiarRol', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    IDUsuario: { type: sql.Int, value: idUsuario },
    CodigoRol: { type: sql.VarChar(20), value: rol },
  });
}

function listar(
  idAccion: number,
  filtros: Record<string, { type: sql.ISqlType | (() => sql.ISqlType); value: unknown }> = {},
) {
  return ejecutarSp<FilaUsuario>(app, 'dbo.SP_Usuarios_Listar', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    ...filtros,
  });
}

async function bitacoraDe(idUsuario: number) {
  const r = await admin
    .request()
    .input('id', sql.BigInt, idUsuario)
    .query<{ Accion: string; ValorAnterior: string | null; ValorNuevo: string | null; IDUsuario: number | null }>(
      `SELECT Accion, ValorAnterior, ValorNuevo, IDUsuario FROM dbo.Bitacora
       WHERE Modulo = 'Usuarios' AND Entidad = 'Usuario' AND IDEntidad = @id ORDER BY IDBitacora`,
    );
  return r.recordset;
}

async function tokensVigentes(idUsuario: number): Promise<number> {
  const r = await admin
    .request()
    .input('id', sql.Int, idUsuario)
    .query<{ n: number }>('SELECT COUNT(*) AS n FROM dbo.RefreshTokens WHERE IDUsuario = @id AND RevocadoEn IS NULL');
  return r.recordset[0]?.n ?? -1;
}

async function darSesion(idUsuario: number) {
  await ejecutarSp(app, 'dbo.SP_Auth_RegistrarAccesoExitoso', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    HashToken: { type: sql.VarBinary(32), value: hashToken() },
    Familia: { type: sql.UniqueIdentifier, value: randomUUID() },
    ExpiraEn: { type: sql.DateTime2(3), value: new Date(Date.now() + 86_400_000) },
  });
}

/** Deja como únicos administradores activos a los indicados (prepara el caso "último admin"). */
async function soloEstosAdminsActivos(...ids: number[]) {
  await admin.request().query(`
    UPDATE u SET Activo = 0 FROM dbo.Usuarios AS u JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE r.Codigo = 'ADMIN' AND u.IDUsuario NOT IN (${ids.map(Number).join(',')});`);
}

describe('FR-014: SP_Usuarios_CrearUsuarioInterno', () => {
  it('un ADMIN crea un OPERADOR y queda en bitácora sin el hash', async () => {
    const { recordset } = await crearInterno(idAdmin);
    const creado = recordset[0];
    expect(creado).toMatchObject({ CodigoRol: 'OPERADOR', Activo: true });

    const bitacora = await bitacoraDe(creado?.IDUsuario ?? 0);
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0]).toMatchObject({ Accion: 'CREAR', ValorAnterior: null, IDUsuario: idAdmin });
    expect(bitacora[0]?.ValorNuevo).toContain('OPERADOR');
    expect(bitacora[0]?.ValorNuevo).not.toMatch(/HashContrasena|argon2/);
  });

  it('un OPERADOR no puede crear usuarios', async () => {
    const operador = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' });
    await esperarErrorSql(crearInterno(operador.idUsuario), 50003, 'PERMISO_DENEGADO');
  });

  it('un ADMIN desactivado no puede crear usuarios', async () => {
    const inactivo = await crearUsuarioDirecto(admin, { rol: 'ADMIN', activo: false });
    await esperarErrorSql(crearInterno(inactivo.idUsuario), 50003, 'PERMISO_DENEGADO');
  });

  it('rechaza un rol inexistente y un correo repetido', async () => {
    await esperarErrorSql(crearInterno(idAdmin, correoUnico(), 'SUPERUSUARIO'), 50001, 'VALIDACION');
    const correo = correoUnico();
    await crearInterno(idAdmin, correo);
    await esperarErrorSql(crearInterno(idAdmin, correo.toUpperCase()), 50101, 'CORREO_EN_USO');
  });
});

describe('FR-015: SP_Usuarios_CambiarEstado', () => {
  it('desactivar revoca los refresh tokens vigentes y registra DESACTIVAR', async () => {
    const cliente = await crearUsuarioDirecto(admin);
    await darSesion(cliente.idUsuario);
    await darSesion(cliente.idUsuario);
    expect(await tokensVigentes(cliente.idUsuario)).toBe(2);

    const { recordset } = await cambiarEstado(idAdmin, cliente.idUsuario, false);
    expect(recordset[0]?.Activo).toBe(false);
    expect(await tokensVigentes(cliente.idUsuario)).toBe(0);

    const motivos = await admin
      .request()
      .input('id', sql.Int, cliente.idUsuario)
      .query<{ MotivoRevocacion: string }>(
        'SELECT DISTINCT MotivoRevocacion FROM dbo.RefreshTokens WHERE IDUsuario = @id',
      );
    expect(motivos.recordset).toEqual([{ MotivoRevocacion: 'DESACTIVADO' }]);

    const [registro] = await bitacoraDe(cliente.idUsuario);
    expect(registro).toMatchObject({ Accion: 'DESACTIVAR', IDUsuario: idAdmin });
    expect(JSON.parse(registro?.ValorAnterior ?? '{}')).toEqual({ Activo: true });
    expect(JSON.parse(registro?.ValorNuevo ?? '{}')).toEqual({ Activo: false });
  });

  it('reactivar registra REACTIVAR y repetir el mismo estado no escribe bitácora', async () => {
    const cliente = await crearUsuarioDirecto(admin, { activo: false });
    await cambiarEstado(idAdmin, cliente.idUsuario, true);
    await cambiarEstado(idAdmin, cliente.idUsuario, true);
    expect((await bitacoraDe(cliente.idUsuario)).map((b) => b.Accion)).toEqual(['REACTIVAR']);
  });

  it('usuario inexistente → 50004; actor sin rol ADMIN → 50003', async () => {
    await esperarErrorSql(cambiarEstado(idAdmin, 2_000_000_000, false), 50004, 'NO_ENCONTRADO');
    const cliente = await crearUsuarioDirecto(admin);
    await esperarErrorSql(cambiarEstado(cliente.idUsuario, idAdmin, false), 50003, 'PERMISO_DENEGADO');
  });
});

describe('FR-016: protección del último administrador', () => {
  it('no se puede desactivar al último ADMIN activo', async () => {
    await soloEstosAdminsActivos(idAdmin);
    await esperarErrorSql(cambiarEstado(idAdmin, idAdmin, false), 50201, 'ULTIMO_ADMIN');
  });

  it('no se puede quitar el rol al último ADMIN activo', async () => {
    await soloEstosAdminsActivos(idAdmin);
    await esperarErrorSql(cambiarRol(idAdmin, idAdmin, 'OPERADOR'), 50201, 'ULTIMO_ADMIN');
  });

  it('con otro ADMIN activo sí se puede desactivar', async () => {
    const otro = await crearUsuarioDirecto(admin, { rol: 'ADMIN' });
    await soloEstosAdminsActivos(idAdmin, otro.idUsuario);
    const { recordset } = await cambiarEstado(idAdmin, otro.idUsuario, false);
    expect(recordset[0]?.Activo).toBe(false);
  });

  it('dos admins desactivándose entre sí a la vez: solo uno lo logra', async () => {
    const otro = await crearUsuarioDirecto(admin, { rol: 'ADMIN' });
    await soloEstosAdminsActivos(idAdmin, otro.idUsuario);

    const resultados = await Promise.allSettled([
      cambiarEstado(idAdmin, otro.idUsuario, false),
      cambiarEstado(otro.idUsuario, idAdmin, false),
    ]);
    const cumplidos = resultados.filter((r) => r.status === 'fulfilled');
    const rechazados = resultados.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(cumplidos).toHaveLength(1);
    expect(rechazados).toHaveLength(1);
    // El perdedor ya no es ADMIN activo (50003) o sería el último (50201); nunca un deadlock.
    expect([50003, 50201]).toContain((rechazados[0]?.reason as { number?: number }).number);

    const activos = await admin
      .request()
      .input('a', sql.Int, idAdmin)
      .input('b', sql.Int, otro.idUsuario)
      .query<{ n: number }>('SELECT COUNT(*) AS n FROM dbo.Usuarios WHERE IDUsuario IN (@a, @b) AND Activo = 1');
    expect(activos.recordset[0]?.n).toBe(1);
  });
});

describe('SP_Usuarios_CambiarRol', () => {
  it('cambia el rol, revoca los tokens y registra MODIFICAR', async () => {
    const cliente = await crearUsuarioDirecto(admin);
    await darSesion(cliente.idUsuario);

    const { recordset } = await cambiarRol(idAdmin, cliente.idUsuario, 'OPERADOR');
    expect(recordset[0]?.CodigoRol).toBe('OPERADOR');
    expect(await tokensVigentes(cliente.idUsuario)).toBe(0);

    const [registro] = await bitacoraDe(cliente.idUsuario);
    expect(registro?.Accion).toBe('MODIFICAR');
    expect(JSON.parse(registro?.ValorAnterior ?? '{}')).toEqual({ CodigoRol: 'CLIENTE' });
    expect(JSON.parse(registro?.ValorNuevo ?? '{}')).toEqual({ CodigoRol: 'OPERADOR' });
  });

  it('rechaza un rol inexistente', async () => {
    const cliente = await crearUsuarioDirecto(admin);
    await esperarErrorSql(cambiarRol(idAdmin, cliente.idUsuario, 'ROOT'), 50001, 'VALIDACION');
  });
});

describe('SP_Usuarios_Listar y SP_Usuarios_Obtener', () => {
  it('pagina, filtra y ordena con lista blanca', async () => {
    const etiqueta = `lista${sufijo()}`;
    for (const n of [3, 1, 2]) {
      await crearUsuarioDirecto(admin, { rol: n === 3 ? 'OPERADOR' : 'CLIENTE', correo: `${etiqueta}.${n}@prueba.gt` });
    }
    const busqueda = { Busqueda: { type: sql.NVarChar(100), value: etiqueta } };

    const pagina1 = await listar(idAdmin, {
      ...busqueda,
      TamanoPagina: { type: sql.Int, value: 2 },
      OrdenarPor: { type: sql.VarChar(20), value: 'Correo' },
      Direccion: { type: sql.VarChar(4), value: 'ASC' },
    });
    expect(pagina1.recordset.map((u) => u.Correo)).toEqual([`${etiqueta}.1@prueba.gt`, `${etiqueta}.2@prueba.gt`]);
    expect(pagina1.recordset[0]?.TotalFilas).toBe(3);

    const pagina2 = await listar(idAdmin, {
      ...busqueda,
      Pagina: { type: sql.Int, value: 2 },
      TamanoPagina: { type: sql.Int, value: 2 },
      OrdenarPor: { type: sql.VarChar(20), value: 'Correo' },
      Direccion: { type: sql.VarChar(4), value: 'ASC' },
    });
    expect(pagina2.recordset.map((u) => u.Correo)).toEqual([`${etiqueta}.3@prueba.gt`]);

    const operadores = await listar(idAdmin, { ...busqueda, CodigoRol: { type: sql.VarChar(20), value: 'OPERADOR' } });
    expect(operadores.recordset).toHaveLength(1);
  });

  it.each([
    ['OrdenarPor', 'HashContrasena'],
    ['Direccion', 'DROP'],
  ])('rechaza %s = %s', async (parametro, valor) => {
    await esperarErrorSql(
      listar(idAdmin, { [parametro]: { type: sql.VarChar(20), value: valor } }),
      50001,
      'VALIDACION',
    );
  });

  it('rechaza un tamaño de página mayor a 100', async () => {
    await esperarErrorSql(listar(idAdmin, { TamanoPagina: { type: sql.Int, value: 101 } }), 50001, 'VALIDACION');
  });

  it('Obtener devuelve el detalle sin el hash; inexistente → 50004', async () => {
    const cliente = await crearUsuarioDirecto(admin);
    const params = (id: number) => ({
      IDUsuarioAccion: { type: sql.Int, value: idAdmin },
      IDUsuario: { type: sql.Int, value: id },
    });
    const { recordset } = await ejecutarSp<Record<string, unknown>>(
      app,
      'dbo.SP_Usuarios_Obtener',
      params(cliente.idUsuario),
    );
    expect(recordset[0]).toMatchObject({ IDUsuario: cliente.idUsuario, IntentosFallidos: 0 });
    expect(recordset[0]).not.toHaveProperty('HashContrasena');
    await esperarErrorSql(ejecutarSp(app, 'dbo.SP_Usuarios_Obtener', params(2_000_000_000)), 50004, 'NO_ENCONTRADO');
  });
});
