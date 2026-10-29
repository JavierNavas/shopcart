import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { errores } from '../errors/AppError.js';
import { verificarAccessToken } from '../modules/auth/tokens.js';

const claims = z.object({
  sub: z.string().regex(/^\d+$/),
  rol: z.enum(['CLIENTE', 'OPERADOR', 'ADMIN']),
});

/** Exige un access token válido y deja la identidad en req.usuario (constitución III). */
export const autenticar: RequestHandler = (req, _res, next) => {
  const [esquema, token] = (req.headers.authorization ?? '').split(' ');
  if (esquema !== 'Bearer' || !token) {
    next(errores.sesionRequerida());
    return;
  }

  try {
    const { sub, rol } = claims.parse(verificarAccessToken(token));
    req.usuario = { idUsuario: Number(sub), rol };
    next();
  } catch (err) {
    next(
      err instanceof jwt.TokenExpiredError ? errores.sesionExpirada() : errores.sesionInvalida(),
    );
  }
};

/** Para rutas que también admiten invitados: sin cabecera Authorization sigue sin identidad; con una inválida es 401. */
export const autenticarOpcional: RequestHandler = (req, res, next) => {
  if (req.headers.authorization === undefined) {
    next();
    return;
  }
  autenticar(req, res, next);
};

/** Identidad de la sesión; solo se usa en rutas que ya pasaron por autenticar. */
export function usuarioDe(req: Parameters<RequestHandler>[0]) {
  if (!req.usuario) throw errores.sesionRequerida();
  return req.usuario;
}
