import { Router } from 'express';
import { autenticar, autenticarOpcional } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './carrito.controller.js';
import { aplicarCuponBody } from '../cupones/cupones.schemas.js';
import { agregarBody, cantidadBody, carritoHeaders, tokenObligatorio, varianteParams } from './carrito.schemas.js';

/** Carrito de cliente (JWT) o invitado (X-Carrito-Token), montado en /api/carrito. */
export function crearRutasCarrito(): Router {
  const rutas = Router();

  // Fusión y cupones solo con sesión de cliente (el límite por cliente necesita saber quién es).
  rutas.post('/fusionar', autenticar, requireRole('CLIENTE'), validate({ headers: tokenObligatorio }), controlador.fusionar);
  rutas.post('/cupon', autenticar, requireRole('CLIENTE'), validate({ body: aplicarCuponBody }), controlador.aplicarCupon);
  rutas.delete('/cupon', autenticar, requireRole('CLIENTE'), controlador.quitarCupon);

  // El resto admite invitados; el SP rechaza a OPERADOR y ADMIN (403).
  rutas.use(autenticarOpcional);
  rutas.get('/', validate({ headers: carritoHeaders }), controlador.obtener);
  rutas.delete('/', validate({ headers: carritoHeaders }), controlador.vaciar);
  rutas.post('/items', validate({ headers: carritoHeaders, body: agregarBody }), controlador.agregar);
  rutas.put('/items/:idVariante', validate({ headers: carritoHeaders, params: varianteParams, body: cantidadBody }), controlador.cambiarCantidad);
  rutas.delete('/items/:idVariante', validate({ headers: carritoHeaders, params: varianteParams }), controlador.quitar);
  return rutas;
}
