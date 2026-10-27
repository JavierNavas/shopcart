import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/AppError.js';

/** Límite de intentos por IP en los endpoints de autenticación (FR-008). */
export function limitarAutenticacion(porMinuto: number) {
  return rateLimit({
    windowMs: 60_000,
    limit: porMinuto,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('DEMASIADOS_INTENTOS', 429, 'Demasiados intentos, espere un minuto'));
    },
  });
}
