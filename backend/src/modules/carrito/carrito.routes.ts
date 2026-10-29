import { Router } from 'express';
import { autenticar, autenticarOpcional } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './carrito.controller.js';

/** Carrito de cliente (JWT) o invitado (X-Carrito-Token), montado en /api/carrito. */
export function crearRutasCarrito(): Router {
  const rutas = Router();

  // Fusión y cupones solo con sesión de cliente (el límite por cliente necesita saber quién es).
  rutas.post('/fusionar', autenticar, requireRole('CLIENTE'), controlador.fusionar);
  rutas.post('/cupon', autenticar, requireRole('CLIENTE'), controlador.aplicarCupon);
  rutas.delete('/cupon', autenticar, requireRole('CLIENTE'), controlador.quitarCupon);

  // El resto admite invitados; el SP rechaza a OPERADOR y ADMIN (403).
  rutas.use(autenticarOpcional);
  rutas.get('/', controlador.obtener);
  rutas.delete('/', controlador.vaciar);
  rutas.post('/items', controlador.agregar);
  rutas.put('/items/:idVariante', controlador.cambiarCantidad);
  rutas.delete('/items/:idVariante', controlador.quitar);
  return rutas;
}
