import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './checkout.controller.js';
import { iniciarBody, pagarBody, pagarHeaders } from './checkout.schemas.js';

/** Checkout y pago del cliente de la sesión (montadas en /api/checkout). */
export function crearRutasCheckout(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('CLIENTE'));

  rutas.post('/', validate({ body: iniciarBody }), controlador.iniciar);
  rutas.get('/:id', validate({ params: idParams }), controlador.obtener);
  rutas.delete('/:id', validate({ params: idParams }), controlador.cancelar);
  rutas.post('/:id/pagar', validate({ params: idParams, headers: pagarHeaders, body: pagarBody }), controlador.pagar);
  return rutas;
}
