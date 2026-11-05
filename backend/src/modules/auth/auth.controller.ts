import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { manejador } from '../../http/manejador.js';
import { loginBody, registroBody } from './auth.schemas.js';
import * as servicio from './auth.service.js';

// Controladores delgados: leen datos validados, llaman al servicio y responden.

const COOKIE = 'rt';
const opcionesCookie = (): CookieOptions => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  path: '/api/auth',
});

function guardarRefresh(res: Response, token: string) {
  res.cookie(COOKIE, token, { ...opcionesCookie(), maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 3_600_000 });
}

const leerRefresh = (req: Request): string | undefined => {
  const valor: unknown = req.cookies?.[COOKIE];
  return typeof valor === 'string' && valor.length > 0 ? valor : undefined;
};

export const registro = manejador({ body: registroBody }, async ({ body }, res) => {
  res.status(201).json({ usuario: await servicio.registrar(body) });
});

export const login = manejador({ body: loginBody }, async ({ body }, res) => {
  const { refreshToken, accessToken, expiraEn, usuario } = await servicio.iniciarSesion(body);
  guardarRefresh(res, refreshToken);
  res.json({ accessToken, expiraEn, usuario });
});

export const refresh = manejador({}, async ({ req }, res) => {
  try {
    const { refreshToken, accessToken, expiraEn } = await servicio.refrescar(leerRefresh(req));
    guardarRefresh(res, refreshToken);
    res.json({ accessToken, expiraEn });
  } catch (err) {
    // Solo una sesión rechazada borra la cookie; una falla temporal permite reintentar.
    if (err instanceof AppError && err.estado === 401) res.clearCookie(COOKIE, opcionesCookie());
    throw err;
  }
});

export const logout = manejador({}, async ({ req }, res) => {
  await servicio.cerrarSesion(leerRefresh(req));
  res.clearCookie(COOKIE, opcionesCookie());
  res.status(204).end();
});

export const yo = manejador({}, async ({ sesion }, res) => {
  res.json({ usuario: await servicio.perfil(sesion.idUsuario) });
});
