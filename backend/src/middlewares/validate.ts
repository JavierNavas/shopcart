import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../errors/AppError.js';

export interface Esquemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
  /** Cabeceras (en minúsculas, como las entrega Node). */
  headers?: z.ZodType;
}

/**
 * Valida body, query, params y cabeceras con zod antes de llegar al controlador.
 * Los datos ya validados quedan en req.validado (el controlador nunca lee req.body crudo).
 */
export function validate(esquemas: Esquemas): RequestHandler {
  return (req, _res, next) => {
    const validado: Record<string, unknown> = {};
    const detalles: { campo: string; mensaje: string }[] = [];

    for (const parte of ['body', 'query', 'params', 'headers'] as const) {
      const esquema = esquemas[parte];
      if (!esquema) continue;
      const resultado = esquema.safeParse(req[parte] ?? {});
      if (resultado.success) {
        validado[parte] = resultado.data;
      } else {
        for (const issue of resultado.error.issues) {
          detalles.push({ campo: [parte, ...issue.path].join('.'), mensaje: issue.message });
        }
      }
    }

    if (detalles.length > 0) {
      next(new AppError('VALIDACION', 400, 'Los datos enviados no son válidos', detalles));
      return;
    }
    req.validado = validado;
    next();
  };
}
