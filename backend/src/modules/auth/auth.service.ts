import { env } from '../../config/env.js';
import argon2 from 'argon2';
import { AppError } from '../../errors/AppError.js';
import type { CodigoRol } from '../../types/express.js';
import * as repo from './auth.repository.js';
import type { LoginBody, RegistroBody } from './auth.schemas.js';
import { firmarAccessToken, hashRefreshToken, nuevaFamilia, nuevoRefreshToken, type AccessToken } from './tokens.js';

// Parámetros mínimos recomendados por OWASP para argon2id.
const OPCIONES_ARGON2 = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

// Hash de una contraseña que nadie tiene: si el correo no existe se verifica contra él igual,
// para que el tiempo de respuesta no revele qué correos están registrados.
let hashFicticio: Promise<string> | undefined;
const obtenerHashFicticio = () => (hashFicticio ??= argon2.hash('cuenta-inexistente', OPCIONES_ARGON2));

const credencialesInvalidas = () => new AppError('CREDENCIALES_INVALIDAS', 401, 'Correo o contraseña incorrectos');

const cuentaBloqueada = (hasta: Date) =>
  new AppError('CUENTA_BLOQUEADA', 423, 'La cuenta está bloqueada temporalmente por intentos fallidos', [
    { bloqueadoHasta: hasta.toISOString() },
  ]);

export interface UsuarioPublico {
  idUsuario: number;
  correo: string;
  nombres: string;
  apellidos: string;
  rol: CodigoRol;
}

export interface Sesion extends AccessToken {
  usuario: UsuarioPublico;
  refreshToken: string;
}

function aPublico(fila: repo.UsuarioFila): UsuarioPublico {
  return {
    idUsuario: fila.IDUsuario,
    correo: fila.Correo,
    nombres: fila.Nombres,
    apellidos: fila.Apellidos,
    rol: fila.CodigoRol,
  };
}

export const hashContrasena = (contrasena: string) => argon2.hash(contrasena, OPCIONES_ARGON2);

export async function registrar(datos: RegistroBody): Promise<UsuarioPublico> {
  return aPublico(await repo.registrarCliente({ ...datos, hashContrasena: await hashContrasena(datos.contrasena) }));
}

export async function iniciarSesion({ correo, contrasena }: LoginBody): Promise<Sesion> {
  const credenciales = await repo.obtenerCredenciales(correo);
  if (!credenciales) {
    await argon2.verify(await obtenerHashFicticio(), contrasena);
    throw credencialesInvalidas();
  }

  if (credenciales.BloqueadoHasta && credenciales.BloqueadoHasta > new Date()) {
    throw cuentaBloqueada(credenciales.BloqueadoHasta);
  }

  const valida = await argon2.verify(credenciales.HashContrasena, contrasena);
  if (!valida) {
    const { BloqueadoHasta } = await repo.registrarAccesoFallido(credenciales.IDUsuario);
    if (BloqueadoHasta && BloqueadoHasta > new Date()) throw cuentaBloqueada(BloqueadoHasta);
    throw credencialesInvalidas();
  }

  if (!credenciales.Activo) throw credencialesInvalidas();

  const refresh = nuevoRefreshToken();
  const usuario = aPublico(
    await repo
      .registrarAccesoExitoso({
        idUsuario: credenciales.IDUsuario,
        hashToken: refresh.hash,
        familia: nuevaFamilia(),
        expiraEn: refresh.expiraEn,
      })
      .catch(async (err: unknown) => {
        // Otra petición simultánea bloqueó la cuenta: la respuesta debe ser idéntica a la de un intento fallido
        // para no revelar que esta contraseña era la correcta.
        if (!(err instanceof AppError) || err.codigo !== 'CUENTA_BLOQUEADA') throw err;
        const actual = await repo.obtenerCredenciales(correo);
        throw cuentaBloqueada(actual?.BloqueadoHasta ?? new Date());
      }),
  );
  return { ...firmarAccessToken(usuario.idUsuario, usuario.rol), usuario, refreshToken: refresh.token };
}

export async function refrescar(refreshToken: string | undefined): Promise<AccessToken & { refreshToken: string }> {
  if (!refreshToken) throw new AppError('REFRESH_INVALIDO', 401, 'La sesión no es válida');
  const nuevo = nuevoRefreshToken();
  const { IDUsuario, CodigoRol } = await repo.rotarRefreshToken({
    hashActual: hashRefreshToken(refreshToken),
    hashNuevo: nuevo.hash,
    expiraEn: nuevo.expiraEn,
    graciaSegundos: env.REFRESH_GRACIA_SEGUNDOS,
  });
  return { ...firmarAccessToken(IDUsuario, CodigoRol), refreshToken: nuevo.token };
}

export async function cerrarSesion(refreshToken: string | undefined): Promise<void> {
  if (refreshToken) await repo.cerrarSesion(hashRefreshToken(refreshToken));
}

export async function perfil(idUsuario: number) {
  const fila = await repo.obtenerPerfil(idUsuario);
  return { ...aPublico(fila), telefono: fila.Telefono, activo: fila.Activo };
}
