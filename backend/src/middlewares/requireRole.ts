import type { RequestHandler } from 'express';
import { errores } from '../errors/AppError.js';
import type { CodigoRol } from '../types/express.js';
import { usuarioDe } from './auth.js';

/** Solo deja pasar a los roles indicados; va siempre después de autenticar (FR-013). */
export function requireRole(...roles: CodigoRol[]): RequestHandler {
  return (req, _res, next) => {
    if (!roles.includes(usuarioDe(req).rol)) {
      next(errores.permisoDenegado());
      return;
    }
    next();
  };
}
