import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './inventario.controller.js';

/** Inventario, OPERADOR y ADMIN (montadas en /api/inventario). */
export function crearRutasInventario(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('OPERADOR', 'ADMIN'));

  rutas.get('/existencias', controlador.existencias);
  rutas.get('/verificacion', controlador.verificacion);
  rutas.post('/variantes/:id/entradas', controlador.entrada);
  rutas.post('/variantes/:id/ajustes', controlador.ajuste);
  rutas.get('/variantes/:id/kardex', controlador.kardex);
  return rutas;
}
