import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';

export function crearRutasUsuarios(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/', (_req, res) => {
    res.json({ items: [], page: 1, pageSize: 20, total: 0 });
  });

  return rutas;
}
