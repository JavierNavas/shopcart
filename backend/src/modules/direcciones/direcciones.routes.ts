import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './direcciones.controller.js';

/** Direcciones de entrega del cliente de la sesión (montadas en /api/direcciones). */
export function crearRutasDirecciones(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('CLIENTE'));

  rutas.get('/', controlador.listar);
  rutas.post('/', controlador.crear);
  rutas.put('/:id', controlador.actualizar);
  rutas.delete('/:id', controlador.eliminar);
  return rutas;
}
