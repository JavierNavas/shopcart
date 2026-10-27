export interface DetalleError {
  campo?: string;
  mensaje?: string;
  [clave: string]: unknown;
}

/** Error de negocio con código estable (lo usa el frontend para mostrar mensajes específicos). */
export class AppError extends Error {
  constructor(
    readonly codigo: string,
    readonly estado: number,
    message: string,
    readonly detalles: DetalleError[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
