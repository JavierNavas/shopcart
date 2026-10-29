import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './reportes.controller.js';

/** Reportes del dashboard, solo ADMIN (montadas en /api/admin/reportes). */
export function crearRutasReportes(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/resumen', controlador.resumen);
  rutas.get('/ventas', controlador.ventas);
  rutas.get('/ventas-por-categoria', controlador.ventasPorCategoria);
  rutas.get('/top-productos', controlador.topProductos);
  rutas.get('/carritos-abandonados', controlador.carritosAbandonados);
  return rutas;
}
