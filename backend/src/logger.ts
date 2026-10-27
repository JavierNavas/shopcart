import { pino, type DestinationStream } from 'pino';
import { env } from './config/env.js';

/** Logger JSON de la aplicación; las pruebas pasan su propio destino para leer lo que se escribe. */
export function crearLogger(destino?: DestinationStream) {
  return pino(
    {
      level: env.NODE_ENV === 'test' && !destino ? 'silent' : 'info',
      base: { servicio: 'shopcart-api' },
      timestamp: () => `,"fecha":"${new Date().toISOString()}"`,
      formatters: { level: (nivel) => ({ nivel }) },
      // Nunca registrar credenciales ni tokens, aunque algún log llegue a incluirlos.
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.contrasena',
          '*.contrasenaActual',
          '*.token',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[OCULTO]',
      },
    },
    destino,
  );
}

export const logger = crearLogger();
