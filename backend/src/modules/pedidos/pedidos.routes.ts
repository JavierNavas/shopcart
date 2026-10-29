import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './pedidos.controller.js';

/** Pedidos (montadas en /api/pedidos): el cliente ve los suyos; operador y admin, todos. */
export function crearRutasPedidos(): Router {
  const rutas = Router();
  rutas.use(autenticar);

  rutas.get('/', controlador.listar);
  rutas.get('/:id', controlador.obtener);
  // Qué rol puede hacer cada cambio lo decide la tabla TransicionPedidoRoles en la base.
  rutas.post('/:id/estado', controlador.cambiarEstado);
  rutas.post('/:id/devoluciones', requireRole('OPERADOR', 'ADMIN'), controlador.registrarDevolucion);
  return rutas;
}
