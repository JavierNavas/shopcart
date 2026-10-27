import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './usuarios.controller.js';
import { crearBody, estadoBody, listarQuery, rolBody } from './usuarios.schemas.js';

export function crearRutasUsuarios(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/', validate({ query: listarQuery }), controlador.listar);
  rutas.post('/', validate({ body: crearBody }), controlador.crear);
  rutas.get('/:id', validate({ params: idParams }), controlador.obtener);
  rutas.patch('/:id/estado', validate({ params: idParams, body: estadoBody }), controlador.cambiarEstado);
  rutas.patch('/:id/rol', validate({ params: idParams, body: rolBody }), controlador.cambiarRol);

  return rutas;
}
