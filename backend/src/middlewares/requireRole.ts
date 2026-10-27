import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';
import type { CodigoRol } from '../types/express.js';
import { usuarioDe } from './auth.js';

/** Solo deja pasar a los roles indicados; va siempre después de autenticar (FR-013). */
export function requireRole(...roles: CodigoRol[]): RequestHandler {
  return (req, _res, next) => {
    if (!roles.includes(usuarioDe(req).rol)) {
      next(new AppError('PERMISO_DENEGADO', 403, 'No tiene permiso para esta operación'));
      return;
    }
    next();
  };
}
