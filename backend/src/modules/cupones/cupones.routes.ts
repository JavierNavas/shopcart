import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './cupones.controller.js';
import { cuponActualizarBody, cuponBody, cuponesQuery } from './cupones.schemas.js';

/** Gestión de cupones, solo ADMIN (montadas en /api/admin/cupones). */
export function crearRutasCupones(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/', validate({ query: cuponesQuery }), controlador.listar);
  rutas.post('/', validate({ body: cuponBody }), controlador.crear);
  rutas.get('/:id', validate({ params: idParams }), controlador.obtener);
  rutas.put('/:id', validate({ params: idParams, body: cuponActualizarBody }), controlador.actualizar);
  rutas.delete('/:id', validate({ params: idParams }), controlador.eliminar);
  return rutas;
}
