import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './pedidos.controller.js';
import { cambiarEstadoBody, devolucionBody, pedidosQuery } from './pedidos.schemas.js';

/** Pedidos (montadas en /api/pedidos): el cliente ve los suyos; operador y admin, todos. */
export function crearRutasPedidos(): Router {
  const rutas = Router();
  rutas.use(autenticar);

  rutas.get('/', validate({ query: pedidosQuery }), controlador.listar);
  rutas.get('/:id', validate({ params: idParams }), controlador.obtener);
  // Qué rol puede hacer cada cambio lo decide la tabla TransicionPedidoRoles en la base.
  rutas.post('/:id/estado', validate({ params: idParams, body: cambiarEstadoBody }), controlador.cambiarEstado);
  rutas.post(
    '/:id/devoluciones',
    requireRole('OPERADOR', 'ADMIN'),
    validate({ params: idParams, body: devolucionBody }),
    controlador.registrarDevolucion,
  );
  return rutas;
}
