import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './cupones.controller.js';

/** Gestión de cupones, solo ADMIN (montadas en /api/admin/cupones). */
export function crearRutasCupones(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/', controlador.listar);
  rutas.post('/', controlador.crear);
  rutas.get('/:id', controlador.obtener);
  rutas.put('/:id', controlador.actualizar);
  rutas.delete('/:id', controlador.eliminar);
  return rutas;
}
