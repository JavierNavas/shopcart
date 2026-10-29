import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './checkout.controller.js';

/** Checkout y pago del cliente de la sesión (montadas en /api/checkout). */
export function crearRutasCheckout(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('CLIENTE'));

  rutas.post('/', controlador.iniciar);
  rutas.get('/:id', controlador.obtener);
  rutas.delete('/:id', controlador.cancelar);
  rutas.post('/:id/pagar', controlador.pagar);
  return rutas;
}
