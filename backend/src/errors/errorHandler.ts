import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from './AppError.js';

export const noEncontrado: RequestHandler = (_req, _res, next) => {
  next(new AppError('NO_ENCONTRADO', 404, 'El recurso no existe'));
};

// Manejo central: toda respuesta de error tiene el formato { error: { code, message, details } }.
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.estado).json({ error: { code: err.codigo, message: err.message, details: err.detalles } });
    return;
  }

  // JSON mal formado (body-parser de Express)
  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res.status(400).json({ error: { code: 'VALIDACION', message: 'El cuerpo no es JSON válido', details: [] } });
    return;
  }

  req.log.error({ err }, 'error no controlado');
  res.status(500).json({ error: { code: 'ERROR_INTERNO', message: 'Ocurrió un error inesperado', details: [] } });
};
