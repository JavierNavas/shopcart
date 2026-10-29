import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { crearRutasDocs } from './docs/docs.routes.js';
import { errorHandler, noEncontrado } from './errors/errorHandler.js';
import { logger } from './logger.js';
import { crearRutasAuth } from './modules/auth/auth.routes.js';
import { crearRutasBitacora } from './modules/bitacora/bitacora.routes.js';
import { crearRutasCarrito } from './modules/carrito/carrito.routes.js';
import { crearRutasCheckout } from './modules/checkout/checkout.routes.js';
import { crearRutasCupones } from './modules/cupones/cupones.routes.js';
import { crearRutasDirecciones } from './modules/direcciones/direcciones.routes.js';
import { crearRutasAdminCatalogo, crearRutasTienda } from './modules/catalogo/catalogo.routes.js';
import { crearRutasInventario } from './modules/inventario/inventario.routes.js';
import { crearRutasPedidos } from './modules/pedidos/pedidos.routes.js';
import { crearRutasReportes } from './modules/reportes/reportes.routes.js';
import { crearRutasUsuarios } from './modules/usuarios/usuarios.routes.js';

export interface OpcionesApp {
  /** Rutas adicionales bajo /api (solo para pruebas). */
  rutasExtra?: Router;
  /** Intentos por minuto e IP en /api/auth; por defecto RATE_LIMIT_AUTH_MAX. */
  limiteAuthPorMinuto?: number;
  /** Logger a usar; por defecto el de la aplicación (las pruebas pasan uno que capturan). */
  logger?: Logger;
}

// Un X-Request-Id del cliente se reutiliza solo si es corto y seguro; si no, se genera uno.
const REQUEST_ID_VALIDO = /^[A-Za-z0-9._-]{1,64}$/;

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
      // El frontend lee el identificador de la petición (para los errores) y si un pago fue una repetición.
      exposedHeaders: ['X-Request-Id', 'Idempotent-Replayed'],
    }),
  );
  app.use((_req, res, next) => {
    res.locals.inicio = performance.now();
    next();
  });
  app.use(
    pinoHttp({
      logger: opciones.logger ?? logger,
      genReqId: (req, res) => {
        const propio = req.headers['x-request-id'];
        const id = typeof propio === 'string' && REQUEST_ID_VALIDO.test(propio) ? propio : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      // El detalle de cada error lo escribe errorHandler; aquí queda el registro de acceso.
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      quietReqLogger: true,
      customAttributeKeys: { reqId: 'requestId' },
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  // Después del log: un JSON mal formado también queda registrado con su requestId.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.get('/salud', (_req, res) => {
    res.json({ estado: 'ok' });
  });
  api.use(crearRutasDocs());
  api.use('/auth', crearRutasAuth(opciones.limiteAuthPorMinuto ?? env.RATE_LIMIT_AUTH_MAX));
  api.use('/usuarios', crearRutasUsuarios());
  api.use('/catalogo', crearRutasTienda());
  api.use('/admin/catalogo', crearRutasAdminCatalogo());
  api.use('/inventario', crearRutasInventario());
  api.use('/carrito', crearRutasCarrito());
  api.use('/admin/cupones', crearRutasCupones());
  api.use('/direcciones', crearRutasDirecciones());
  api.use('/checkout', crearRutasCheckout());
  api.use('/pedidos', crearRutasPedidos());
  api.use('/admin/reportes', crearRutasReportes());
  api.use('/admin/bitacora', crearRutasBitacora());
  if (opciones.rutasExtra) api.use(opciones.rutasExtra);

  app.use('/api', api);
  app.use(noEncontrado);
  app.use(errorHandler);
  return app;
}
