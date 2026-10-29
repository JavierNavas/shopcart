import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './usuarios.controller.js';

export function crearRutasUsuarios(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/', controlador.listar);
  rutas.post('/', controlador.crear);
  rutas.get('/:id', controlador.obtener);
  rutas.patch('/:id/estado', controlador.cambiarEstado);
  rutas.patch('/:id/rol', controlador.cambiarRol);

  return rutas;
}
