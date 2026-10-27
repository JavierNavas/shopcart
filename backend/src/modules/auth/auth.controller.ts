import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { usuarioDe } from '../../middlewares/auth.js';
import type { LoginBody, RegistroBody } from './auth.schemas.js';
import * as servicio from './auth.service.js';

// Controladores delgados: leen datos validados, llaman al servicio y responden.

const COOKIE = 'rt';
const opcionesCookie: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/auth',
};

function guardarRefresh(res: Response, token: string) {
  res.cookie(COOKIE, token, { ...opcionesCookie, maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 3_600_000 });
}

const leerRefresh = (req: Request): string | undefined => {
  const valor: unknown = req.cookies?.[COOKIE];
  return typeof valor === 'string' && valor.length > 0 ? valor : undefined;
};

export async function registro(req: Request, res: Response) {
  const usuario = await servicio.registrar(req.validado?.body as RegistroBody);
  res.status(201).json({ usuario });
}

export async function login(req: Request, res: Response) {
  const { refreshToken, accessToken, expiraEn, usuario } = await servicio.iniciarSesion(req.validado?.body as LoginBody);
  guardarRefresh(res, refreshToken);
  res.json({ accessToken, expiraEn, usuario });
}

export async function refresh(req: Request, res: Response) {
  try {
    const { refreshToken, accessToken, expiraEn } = await servicio.refrescar(leerRefresh(req));
    guardarRefresh(res, refreshToken);
    res.json({ accessToken, expiraEn });
  } catch (err) {
    // Solo una sesión rechazada borra la cookie; una falla temporal permite reintentar.
    if (err instanceof AppError && err.estado === 401) res.clearCookie(COOKIE, opcionesCookie);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await servicio.cerrarSesion(leerRefresh(req));
  res.clearCookie(COOKIE, opcionesCookie);
  res.status(204).end();
}

export async function yo(req: Request, res: Response) {
  res.json({ usuario: await servicio.perfil(usuarioDe(req).idUsuario) });
}
