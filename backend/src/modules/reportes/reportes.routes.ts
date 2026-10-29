import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './reportes.controller.js';
import { carritosQuery, periodoQuery, topProductosQuery, ventasQuery } from './reportes.schemas.js';

/** Reportes del dashboard, solo ADMIN (montadas en /api/admin/reportes). */
export function crearRutasReportes(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/resumen', validate({ query: periodoQuery }), controlador.resumen);
  rutas.get('/ventas', validate({ query: ventasQuery }), controlador.ventas);
  rutas.get('/ventas-por-categoria', validate({ query: periodoQuery }), controlador.ventasPorCategoria);
  rutas.get('/top-productos', validate({ query: topProductosQuery }), controlador.topProductos);
  rutas.get('/carritos-abandonados', validate({ query: carritosQuery }), controlador.carritosAbandonados);
  return rutas;
}
