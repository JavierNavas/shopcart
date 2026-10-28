import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './direcciones.controller.js';
import { direccionBody } from './direcciones.schemas.js';

/** Direcciones de entrega del cliente de la sesión (montadas en /api/direcciones). */
export function crearRutasDirecciones(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('CLIENTE'));

  rutas.get('/', controlador.listar);
  rutas.post('/', validate({ body: direccionBody }), controlador.crear);
  rutas.put('/:id', validate({ params: idParams, body: direccionBody }), controlador.actualizar);
  rutas.delete('/:id', validate({ params: idParams }), controlador.eliminar);
  return rutas;
}
