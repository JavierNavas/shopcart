import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';
import { logger } from '../logger.js';
import { AppError, type DetalleError } from './AppError.js';

export const noEncontrado: RequestHandler = (_req, _res, next) => {
  next(new AppError('NO_ENCONTRADO', 404, 'El recurso no existe'));
};

/** Familia del error, para filtrar el log: qué falló y de quién es la responsabilidad. */
export type TipoError = 'VALIDACION' | 'AUTORIZACION' | 'NEGOCIO' | 'BASE_DE_DATOS' | 'INTERNO';

interface ErrorClasificado {
  publico: AppError;
  tipo: TipoError;
  /** Mensaje real (en un 500 no se envía al cliente, solo al log). */
  mensaje: string;
  sqlNumero?: number;
  stack?: string;
}

const ERROR_INTERNO = () => new AppError('ERROR_INTERNO', 500, 'Ocurrió un error inesperado');

function clasificar(err: unknown): ErrorClasificado {
  if (err instanceof AppError) {
    const tipo: TipoError =
      err.codigo === 'VALIDACION' ? 'VALIDACION' : err.estado === 401 || err.estado === 403 ? 'AUTORIZACION' : 'NEGOCIO';
    return { publico: err, tipo, mensaje: err.message };
  }

  const e = err as { status?: number; expose?: boolean; number?: unknown; message?: string; stack?: string };
  // Errores de body-parser de Express (JSON mal formado, cuerpo demasiado grande, ...).
  if (e.expose && typeof e.status === 'number' && e.status >= 400 && e.status < 500) {
    const publico =
      err instanceof SyntaxError
        ? new AppError('VALIDACION', 400, 'El cuerpo no es JSON válido')
        : new AppError(e.status === 413 ? 'CUERPO_DEMASIADO_GRANDE' : 'SOLICITUD_INVALIDA', e.status, 'La petición no es válida');
    return { publico, tipo: 'VALIDACION', mensaje: e.message ?? publico.message };
  }

  const mensaje = e.message ?? String(err);
  if (typeof e.number === 'number') {
    return { publico: ERROR_INTERNO(), tipo: 'BASE_DE_DATOS', mensaje, sqlNumero: e.number, stack: e.stack };
  }
  return { publico: ERROR_INTERNO(), tipo: 'INTERNO', mensaje, stack: e.stack };
}

function registrar(req: Request, res: Response, c: ErrorClasificado) {
  const estado = c.publico.estado;
  const inicio = res.locals.inicio as number | undefined;
  const entrada: Record<string, unknown> = {
    metodo: req.method,
    ruta: req.originalUrl.split('?')[0],
    usuario: req.usuario,
    ip: req.ip,
    estado,
    codigo: c.publico.codigo,
    tipo: c.tipo,
    mensaje: c.mensaje,
    duracionMs: inicio === undefined ? undefined : Math.round(performance.now() - inicio),
  };
  // Solo campo y mensaje: nunca el valor que envió el cliente (podría ser una contraseña).
  if (c.publico.detalles.length > 0) entrada.detalles = c.publico.detalles.map(({ campo, mensaje }) => ({ campo, mensaje }));
  if (c.sqlNumero !== undefined) entrada.sqlNumero = c.sqlNumero;
  // Si el error ocurrió antes de pino-http (p. ej. en helmet o CORS) no hay req.log.
  const log = (req.log as Logger | undefined) ?? logger;
  if (estado >= 500) {
    entrada.stack = c.stack;
    log.error(entrada, 'error en la petición');
  } else {
    log.warn(entrada, 'error en la petición');
  }
}

// Único lugar donde se responde un error: formato { error: { code, message, details, requestId } }
// y una entrada de log por error (warn si es del cliente, error si es del servidor).
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const clasificado = clasificar(err);
  registrar(req, res, clasificado);
  const { codigo, estado, message, detalles } = clasificado.publico;
  res.status(estado).json({
    error: { code: codigo, message, details: detalles satisfies DetalleError[], requestId: req.id },
  });
};
