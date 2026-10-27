import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Router } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { errorHandler, noEncontrado } from './errors/errorHandler.js';
import { logger } from './logger.js';
import { crearRutasAuth } from './modules/auth/auth.routes.js';
import { crearRutasAdminCatalogo, crearRutasTienda } from './modules/catalogo/catalogo.routes.js';
import { crearRutasInventario } from './modules/inventario/inventario.routes.js';
import { crearRutasUsuarios } from './modules/usuarios/usuarios.routes.js';

export interface OpcionesApp {
  /** Rutas adicionales bajo /api (solo para pruebas). */
  rutasExtra?: Router;
  /** Intentos por minuto e IP en /api/auth; por defecto RATE_LIMIT_AUTH_MAX. */
  limiteAuthPorMinuto?: number;
}

export function crearApp(opciones: OpcionesApp = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      // Solo el origen del frontend; cualquier otro no recibe cabeceras CORS.
      origin: (origen, callback) => callback(null, origen === env.CORS_ORIGIN ? origen : false),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  const api = express.Router();
  api.get('/salud', (_req, res) => {
    res.json({ estado: 'ok' });
  });
  api.use('/auth', crearRutasAuth(opciones.limiteAuthPorMinuto ?? env.RATE_LIMIT_AUTH_MAX));
  api.use('/usuarios', crearRutasUsuarios());
  api.use('/catalogo', crearRutasTienda());
  api.use('/admin/catalogo', crearRutasAdminCatalogo());
  api.use('/inventario', crearRutasInventario());
  if (opciones.rutasExtra) api.use(opciones.rutasExtra);

  app.use('/api', api);
  app.use(noEncontrado);
  app.use(errorHandler);
  return app;
}
