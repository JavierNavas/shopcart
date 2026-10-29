import type { Logger } from 'pino';

export interface RecursosApagado {
  servidor: { close: (listo: () => void) => unknown };
  /** Detiene las tareas programadas y espera a la que esté corriendo. */
  detenerTareas: () => Promise<void>;
  cerrarPool: () => Promise<void>;
  logger: Pick<Logger, 'info'>;
}

/**
 * Apagado ordenado: deja de aceptar peticiones, espera las que están en curso y la tarea programada, y al
 * final cierra la conexión a la base. Una segunda señal espera al mismo apagado en lugar de repetirlo.
 */
export function crearApagado(r: RecursosApagado): (senal: string) => Promise<void> {
  let apagado: Promise<void> | undefined;
  return (senal) =>
    (apagado ??= (async () => {
      r.logger.info(`${senal} recibido, cerrando`);
      await Promise.all([new Promise<void>((listo) => r.servidor.close(() => listo())), r.detenerTareas()]);
      await r.cerrarPool();
      r.logger.info('API detenida');
    })());
}
