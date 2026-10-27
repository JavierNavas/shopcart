import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './inventario.controller.js';
import { ajusteBody, entradaBody, existenciasQuery, kardexQuery } from './inventario.schemas.js';

/** Inventario, OPERADOR y ADMIN (montadas en /api/inventario). */
export function crearRutasInventario(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('OPERADOR', 'ADMIN'));

  rutas.get('/existencias', validate({ query: existenciasQuery }), controlador.existencias);
  rutas.get('/verificacion', controlador.verificacion);
  rutas.post('/variantes/:id/entradas', validate({ params: idParams, body: entradaBody }), controlador.entrada);
  rutas.post('/variantes/:id/ajustes', validate({ params: idParams, body: ajusteBody }), controlador.ajuste);
  rutas.get('/variantes/:id/kardex', validate({ params: idParams, query: kardexQuery }), controlador.kardex);
  return rutas;
}
