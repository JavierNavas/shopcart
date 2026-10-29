import type { CodigoError } from './codigos.js';

export interface DetalleError {
  campo?: string;
  mensaje?: string;
  [clave: string]: unknown;
}

/** Error de negocio con código estable (lo usa el frontend para mostrar mensajes específicos). */
export class AppError extends Error {
  constructor(
    readonly codigo: CodigoError,
    readonly estado: number,
    message: string,
    readonly detalles: DetalleError[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

// Errores que arma el propio API en más de un lugar.
export const errores = {
  noEncontrado: (mensaje = 'El recurso no existe') => new AppError('NO_ENCONTRADO', 404, mensaje),
  permisoDenegado: () => new AppError('PERMISO_DENEGADO', 403, 'No tiene permiso para esta operación'),
  sesionRequerida: () => new AppError('TOKEN_INVALIDO', 401, 'Debe iniciar sesión'),
  sesionInvalida: () => new AppError('TOKEN_INVALIDO', 401, 'La sesión no es válida'),
  sesionExpirada: () => new AppError('TOKEN_EXPIRADO', 401, 'La sesión expiró'),
  interno: () => new AppError('ERROR_INTERNO', 500, 'Ocurrió un error inesperado'),
};
