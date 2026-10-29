import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './bitacora.controller.js';

/** Consulta de la bitácora, solo ADMIN (montada en /api/admin/bitacora). */
export function crearRutasBitacora(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));
  rutas.get('/', controlador.listar);
  return rutas;
}
