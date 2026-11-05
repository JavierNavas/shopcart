import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { correoUnico, crearUsuarioDirecto, hashFalso, hashToken, randomUUID } from '../helpers/datos.js';
import { actualizar, insertar } from '../helpers/escenario.js';

// SP de autenticación ejecutados con la identidad real de la aplicación (contracts/sp-auth-usuarios.md).

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
});

const enUnaSemana = () => new Date(Date.now() + 7 * 24 * 3_600_000);

function registrar(correo: string) {
  return ejecutarSp(app, 'dbo.SP_Auth_RegistrarCliente', {
    Correo: { type: sql.NVarChar(254), value: correo },
    HashContrasena: { type: sql.VarChar(255), value: hashFalso() },
    Nombres: { type: sql.NVarChar(100), value: 'Ana' },
    Apellidos: { type: sql.NVarChar(100), value: 'Pérez' },
  });
}

function credenciales(correo: string) {
  return ejecutarSp(app, 'dbo.SP_Auth_ObtenerCredenciales', {
    Correo: { type: sql.NVarChar(254), value: correo },
  });
}

function accesoFallido(idUsuario: number) {
  return ejecutarSp<{ IntentosFallidos: number; BloqueadoHasta: Date | null }>(
    app,
    'dbo.SP_Auth_RegistrarAccesoFallido',
    { IDUsuario: { type: sql.Int, value: idUsuario } },
  );
}

function accesoExitoso(idUsuario: number, token = hashToken(), familia = randomUUID()) {
  return ejecutarSp(app, 'dbo.SP_Auth_RegistrarAccesoExitoso', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    HashToken: { type: sql.VarBinary(32), value: token },
    Familia: { type: sql.UniqueIdentifier, value: familia },
    ExpiraEn: { type: sql.DateTime2(3), value: enUnaSemana() },
  });
}

function rotar(actual: Buffer, nuevo = hashToken(), graciaSegundos = 0) {
  return ejecutarSp<{ IDUsuario: number; CodigoRol: string }>(app, 'dbo.SP_Auth_RotarRefreshToken', {
    HashTokenActual: { type: sql.VarBinary(32), value: actual },
    HashTokenNuevo: { type: sql.VarBinary(32), value: nuevo },
    ExpiraEn: { type: sql.DateTime2(3), value: enUnaSemana() },
    GraciaSegundos: { type: sql.Int, value: graciaSegundos },
  });
}

async function tokensDeFamilia(familia: string) {
  const { recordset } = await admin
    .request()
    .input('Familia', sql.UniqueIdentifier, familia)
    .query<{ RevocadoEn: Date | null; MotivoRevocacion: string | null }>(
      'SELECT RevocadoEn, MotivoRevocacion FROM dbo.RefreshTokens WHERE Familia = @Familia ORDER BY IDRefreshToken',
    );
  return recordset;
}

describe('SP_Auth_RegistrarCliente', () => {
  it('FR-001: crea un cliente activo con el correo normalizado', async () => {
    const correo = correoUnico('ana');
    const { recordset } = await registrar(`  ${correo.toUpperCase()} `);
    expect(recordset[0]).toMatchObject({ Correo: correo, Nombres: 'Ana', Apellidos: 'Pérez', CodigoRol: 'CLIENTE' });
    expect(recordset[0]?.IDUsuario).toBeGreaterThan(0);
  });

  it('FR-001: rechaza un correo ya registrado aunque cambien las mayúsculas', async () => {
    const correo = correoUnico();
    await registrar(correo);
    await esperarErrorSql(registrar(correo.toUpperCase()), 50101, 'CORREO_EN_USO');
  });

  it('dos registros simultáneos del mismo correo: uno gana y el otro recibe CORREO_EN_USO', async () => {
    const correo = correoUnico();
    const resultados = await Promise.allSettled([registrar(correo), registrar(correo)]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const fallo = resultados.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect((fallo?.reason as { number?: number }).number).toBe(50101);
  });
});

describe('SP_Auth_ObtenerCredenciales', () => {
  it('devuelve hash, rol, estado y bloqueo para verificar la contraseña en el API', async () => {
    const { correo } = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' });
    const { recordset } = await credenciales(correo.toUpperCase());
    expect(recordset[0]).toMatchObject({
      HashContrasena: hashFalso(),
      CodigoRol: 'OPERADOR',
      Activo: true,
      BloqueadoHasta: null,
    });
  });

  it('no devuelve filas si el correo no existe', async () => {
    expect((await credenciales(correoUnico())).recordset).toEqual([]);
  });
});

describe('FR-008a: bloqueo tras 4 intentos fallidos', () => {
  it('3 fallos no bloquean; el 4.º bloquea 60 minutos y reinicia el contador', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    for (let i = 1; i <= 3; i++) {
      const { recordset } = await accesoFallido(idUsuario);
      expect(recordset[0]).toEqual({ IntentosFallidos: i, BloqueadoHasta: null });
    }
    const { recordset } = await accesoFallido(idUsuario);
    expect(recordset[0]?.IntentosFallidos).toBe(0);
    const minutos = ((recordset[0]?.BloqueadoHasta?.getTime() ?? 0) - Date.now()) / 60_000;
    expect(minutos).toBeGreaterThan(58);
    expect(minutos).toBeLessThanOrEqual(60.1);
  });

  it('una cuenta bloqueada no puede registrar un acceso exitoso', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await actualizar(admin, 'Usuarios', 'IDUsuario', idUsuario, { BloqueadoHasta: new Date(Date.now() + 3_600_000) });
    await esperarErrorSql(accesoExitoso(idUsuario), 50103, 'CUENTA_BLOQUEADA');
  });

  it('un bloqueo vencido ya no impide entrar', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await actualizar(admin, 'Usuarios', 'IDUsuario', idUsuario, { BloqueadoHasta: new Date(Date.now() - 60_000) });
    await accesoExitoso(idUsuario);
  });
});

describe('SP_Auth_RegistrarAccesoExitoso', () => {
  it('reinicia los intentos fallidos, marca el acceso y guarda el refresh token', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await accesoFallido(idUsuario);
    const familia = randomUUID();
    const { recordset } = await accesoExitoso(idUsuario, hashToken(), familia);
    expect(recordset[0]).toMatchObject({ IDUsuario: idUsuario, CodigoRol: 'CLIENTE' });

    const usuario = await admin
      .request()
      .input('id', idUsuario)
      .query<{ IntentosFallidos: number; UltimoAccesoEn: Date | null }>(
        'SELECT IntentosFallidos, UltimoAccesoEn FROM dbo.Usuarios WHERE IDUsuario = @id',
      );
    expect(usuario.recordset[0]?.IntentosFallidos).toBe(0);
    expect(usuario.recordset[0]?.UltimoAccesoEn).not.toBeNull();
    expect(await tokensDeFamilia(familia)).toHaveLength(1);
  });

  it('FR-015: un usuario inactivo no puede registrar un acceso', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin, { activo: false });
    await esperarErrorSql(accesoExitoso(idUsuario), 50102, 'CREDENCIALES_INVALIDAS');
  });
});

describe('SP_Auth_RotarRefreshToken', () => {
  describe('ventana de gracia: el servidor rotó pero el navegador nunca recibió la cookie nueva', () => {
    async function sesionRotada() {
      const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'CLIENTE' });
      const familia = randomUUID();
      const viejo = hashToken();
      const perdido = hashToken();
      await accesoExitoso(idUsuario, viejo, familia);
      await rotar(viejo, perdido);
      return { idUsuario, familia, viejo, perdido };
    }

    it('acepta el token anterior y deja una sola cadena vigente', async () => {
      const { idUsuario, familia, viejo, perdido } = await sesionRotada();
      const nuevo = hashToken();

      const { recordset } = await rotar(viejo, nuevo, 10);

      expect(recordset[0]?.IDUsuario).toBe(idUsuario);
      const tokens = await tokensDeFamilia(familia);
      expect(tokens.filter((t) => t.RevocadoEn === null)).toHaveLength(1);
      expect(tokens.some((t) => t.MotivoRevocacion === 'REUSO')).toBe(false);
      await expect(rotar(perdido, hashToken(), 0)).rejects.toThrow(/REFRESH_REUSADO/);
    });

    it('se puede repetir dentro de la ventana: dos recargas seguidas', async () => {
      const { viejo } = await sesionRotada();

      await rotar(viejo, hashToken(), 10);
      await expect(rotar(viejo, hashToken(), 10)).resolves.toBeDefined();
    });

    it('fuera de la ventana sigue siendo reúso y cierra la familia', async () => {
      const { familia, viejo } = await sesionRotada();

      await expect(rotar(viejo, hashToken(), 0)).rejects.toThrow(/REFRESH_REUSADO/);

      const tokens = await tokensDeFamilia(familia);
      expect(tokens.every((t) => t.RevocadoEn !== null)).toBe(true);
    });

    it('si el reemplazo ya se usó, es reúso aunque esté dentro de la ventana', async () => {
      const { familia, viejo, perdido } = await sesionRotada();
      await rotar(perdido, hashToken());

      await expect(rotar(viejo, hashToken(), 10)).rejects.toThrow(/REFRESH_REUSADO/);

      const tokens = await tokensDeFamilia(familia);
      expect(tokens.every((t) => t.RevocadoEn !== null)).toBe(true);
    });

    it('una sesión ya cerrada no revive con el token anterior', async () => {
      const { viejo, perdido } = await sesionRotada();
      await ejecutarSp(app, 'dbo.SP_Auth_CerrarSesion', {
        HashToken: { type: sql.VarBinary(32), value: perdido },
      });

      await expect(rotar(viejo, hashToken(), 10)).rejects.toThrow(/REFRESH_REUSADO/);
    });
  });

  it('FR-004: rota un token vigente y enlaza el reemplazo en la misma familia', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' });
    const familia = randomUUID();
    const t1 = hashToken();
    await accesoExitoso(idUsuario, t1, familia);

    const { recordset } = await rotar(t1);
    expect(recordset[0]).toEqual({ IDUsuario: idUsuario, CodigoRol: 'ADMIN' });

    const tokens = await admin
      .request()
      .input('Familia', sql.UniqueIdentifier, familia)
      .query<{ UsadoEn: Date | null; MotivoRevocacion: string | null; IDRefreshTokenReemplazo: string | null }>(
        'SELECT UsadoEn, MotivoRevocacion, IDRefreshTokenReemplazo FROM dbo.RefreshTokens WHERE Familia = @Familia ORDER BY IDRefreshToken',
      );
    expect(tokens.recordset).toHaveLength(2);
    expect(tokens.recordset[0]).toMatchObject({ MotivoRevocacion: 'ROTADO' });
    expect(tokens.recordset[0]?.UsadoEn).not.toBeNull();
    expect(tokens.recordset[0]?.IDRefreshTokenReemplazo).not.toBeNull();
    expect(tokens.recordset[1]).toMatchObject({ MotivoRevocacion: null, IDRefreshTokenReemplazo: null });
  });

  it('FR-005: reusar un token ya rotado revoca toda la familia', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const familia = randomUUID();
    const t1 = hashToken();
    const t2 = hashToken();
    await accesoExitoso(idUsuario, t1, familia);
    await rotar(t1, t2);

    await esperarErrorSql(rotar(t1), 50111, 'REFRESH_REUSADO');

    const tokens = await tokensDeFamilia(familia);
    expect(tokens.every((t) => t.RevocadoEn !== null)).toBe(true);
    expect(tokens[1]?.MotivoRevocacion).toBe('REUSO');
    // El token legítimo más reciente tampoco sirve ya.
    await esperarErrorSql(rotar(t2), 50111, 'REFRESH_REUSADO');
  });

  it('rechaza un token inexistente', async () => {
    await esperarErrorSql(rotar(hashToken()), 50110, 'REFRESH_INVALIDO');
  });

  it('rechaza un token vencido', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const vencido = hashToken();
    await insertar(admin, 'RefreshTokens', {
      IDUsuario: idUsuario,
      HashToken: vencido,
      Familia: randomUUID(),
      CreadoEn: new Date(Date.now() - 8 * 24 * 3_600_000),
      ExpiraEn: new Date(Date.now() - 60_000),
    });
    await esperarErrorSql(rotar(vencido), 50110, 'REFRESH_INVALIDO');
  });

  it('rechaza el token de un usuario desactivado', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const t1 = hashToken();
    await accesoExitoso(idUsuario, t1);
    await actualizar(admin, 'Usuarios', 'IDUsuario', idUsuario, { Activo: false });
    await esperarErrorSql(rotar(t1), 50110, 'REFRESH_INVALIDO');
  });
});

describe('SP_Auth_CerrarSesion', () => {
  it('FR-006: revoca el token vigente y es idempotente', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const familia = randomUUID();
    const t1 = hashToken();
    await accesoExitoso(idUsuario, t1, familia);

    const cerrar = () =>
      ejecutarSp(app, 'dbo.SP_Auth_CerrarSesion', { HashToken: { type: sql.VarBinary(32), value: t1 } });
    await cerrar();
    await cerrar();

    expect(await tokensDeFamilia(familia)).toEqual([expect.objectContaining({ MotivoRevocacion: 'LOGOUT' })]);
    await esperarErrorSql(rotar(t1), 50111, 'REFRESH_REUSADO');
  });
});

describe('SP_Auth_ObtenerPerfil', () => {
  it('devuelve el perfil sin datos sensibles', async () => {
    const { idUsuario, correo } = await crearUsuarioDirecto(admin);
    const { recordset } = await ejecutarSp(app, 'dbo.SP_Auth_ObtenerPerfil', {
      IDUsuario: { type: sql.Int, value: idUsuario },
    });
    expect(recordset[0]).toMatchObject({ IDUsuario: idUsuario, Correo: correo, CodigoRol: 'CLIENTE', Activo: true });
    expect(recordset[0]).not.toHaveProperty('HashContrasena');
  });

  it('responde NO_ENCONTRADO si el usuario no existe', async () => {
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Auth_ObtenerPerfil', { IDUsuario: { type: sql.Int, value: -1 } }),
      50004,
      'NO_ENCONTRADO',
    );
  });
});
